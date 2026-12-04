// @ts-nocheck
"use server";

import { headers } from "next/headers";
import { cached, claim } from "@/lib/cache";
import { isBannedRow } from "@/lib/delivery-db";
import { notifyExperience } from "@/lib/notify";
import { userCards } from "@/lib/profile";
import { getAnnouncement } from "@/lib/supabase";
import { whopsdk } from "@/lib/whop-sdk";
import { addComment } from "./actions";

const UUID = /^[0-9a-f-]{36}$/i;
const enc = encodeURIComponent;

async function sb(path: string, init: RequestInit = {}) {
	const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, {
		...init,
		cache: "no-store",
		headers: {
			apikey: process.env.SUPABASE_SECRET_KEY,
			"Content-Type": "application/json",
			...((init.headers as any) ?? {}),
		},
	});
	if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
	const text = await res.text();
	return text ? JSON.parse(text) : null;
}

async function ctx(experienceId: string) {
	const { userId } = await whopsdk.verifyUserToken(await headers());
	const access: any = await cached(`access:${userId}:${experienceId}`, 60_000, () =>
		whopsdk.users.checkAccess(experienceId, { id: userId }),
	);
	const isAdmin = String(access?.access_level) === "admin";
	return { userId, isAdmin, canView: isAdmin || access?.has_access !== false };
}

async function canWrite(experienceId: string, c: any) {
	if (c.isAdmin) return true;
	if (!c.canView) return false;
	const banned = await cached(`ban:${experienceId}:${c.userId}`, 15_000, () =>
		isBannedRow(experienceId, c.userId),
	).catch(() => false);
	return !banned;
}

function shape(r: any, cards: any, likes: { counts: Record<string, number>; mine: Set<string> }) {
	const card = cards[r.user_id];
	return {
		id: r.id,
		parent_id: r.parent_id ?? null,
		user_id: r.user_id,
		name: card?.name && card.name !== "Member" ? card.name : r.user_name || "Member",
		handle: card?.handle || r.user_handle || "",
		avatar: card?.avatar || "",
		body: r.body,
		created_at: r.created_at,
		edited_at: r.edited_at ?? null,
		likes: likes.counts[r.id] ?? 0,
		liked: likes.mine.has(r.id),
	};
}

// Everything the post screen needs: all comments, their authors' Whop pictures, and likes.
export async function loadThread(experienceId: string, postId: string) {
	if (!UUID.test(postId)) return { ok: false, comments: [], people: [], me: null, error: "Bad post." };
	const c = await ctx(experienceId);
	if (!c.canView) return { ok: false, comments: [], people: [], me: null, error: "No access." };
	const rows: any[] =
		(await sb(
			`announcement_comments?announcement_id=eq.${enc(postId)}&experience_id=eq.${enc(experienceId)}&select=*&order=created_at.asc&limit=500`,
		).catch(() => null)) ?? [];
	let likeRows: any[] = [];
	if (rows.length) {
		likeRows =
			(await sb(
				`comment_likes?comment_id=in.(${rows.map((r) => r.id).join(",")})&select=comment_id,user_id&limit=5000`,
			).catch(() => null)) ?? [];
	}
	const likes = { counts: {} as Record<string, number>, mine: new Set<string>() };
	for (const l of likeRows) {
		likes.counts[l.comment_id] = (likes.counts[l.comment_id] ?? 0) + 1;
		if (l.user_id === c.userId) likes.mine.add(l.comment_id);
	}
	const post: any = await getAnnouncement(experienceId, postId).catch(() => null);
	const cards = await userCards([...rows.map((r) => r.user_id), c.userId, post?.author_id]);
	const comments = rows.map((r) => shape(r, cards, likes));
	const seen = new Set<string>();
	const people: any[] = [];
	for (const id of [post?.author_id, ...rows.map((r) => r.user_id)]) {
		if (!id || id === c.userId || seen.has(id) || !cards[id]?.handle) continue;
		seen.add(id);
		people.push({ id, name: cards[id].name, handle: cards[id].handle, avatar: cards[id].avatar });
	}
	const me = cards[c.userId];
	return {
		ok: true,
		comments,
		people,
		me: { id: c.userId, name: me?.name ?? "Member", handle: me?.handle ?? "", avatar: me?.avatar ?? "", admin: c.isAdmin },
	};
}

// Add a comment, or a reply when parentId is given. Reuses the spam rules of normal comments.
export async function addThreadComment(experienceId: string, postId: string, text: string, parentId: string | null) {
	const r: any = await addComment(experienceId, postId, text);
	if (!r?.ok || !r.comment) return r;
	const c = await ctx(experienceId);
	let parent: any = null;
	let pid: string | null = null;
	if (parentId && UUID.test(parentId)) {
		const found: any[] | null = await sb(
			`announcement_comments?id=eq.${enc(parentId)}&announcement_id=eq.${enc(postId)}&select=id,parent_id,user_id&limit=1`,
		).catch(() => null);
		parent = found?.[0] ?? null;
		if (parent) pid = parent.parent_id ?? parent.id;
	}
	let warning = "";
	if (pid) {
		try {
			await sb(`announcement_comments?id=eq.${enc(r.comment.id)}`, {
				method: "PATCH",
				body: JSON.stringify({ parent_id: pid }),
			});
			r.comment.parent_id = pid;
		} catch {
			pid = null;
			warning = "Posted as a normal comment. Replies need the new database setup.";
		}
	}
	const cards = await userCards([c.userId]);
	const comment = shape(r.comment, cards, { counts: {}, mine: new Set() });

	// tell the person being replied to, and anyone @tagged in this conversation
	try {
		const targets = new Set<string>();
		if (parent && parent.user_id !== c.userId) targets.add(parent.user_id);
		const tags = [...String(text).matchAll(/(^|\s)@([A-Za-z0-9_.]{2,32})/g)].map((m) => m[2].toLowerCase());
		if (tags.length) {
			const part: any[] =
				(await sb(
					`announcement_comments?announcement_id=eq.${enc(postId)}&select=user_id,user_handle&limit=500`,
				).catch(() => null)) ?? [];
			for (const p of part) {
				if (p.user_id !== c.userId && tags.includes(String(p.user_handle ?? "").toLowerCase())) targets.add(p.user_id);
			}
		}
		const list = [...targets].filter((id) => claim(`rn:${postId}:${id}`, 20_000)).slice(0, 5);
		if (list.length) {
			await notifyExperience({
				experienceId,
				title: `${comment.name} ${parent ? "replied to you" : "mentioned you"}`,
				content: String(text).slice(0, 120),
				userIds: list,
			});
		}
	} catch {}
	return { ok: true, comment, warning };
}

// Members edit their own comments (admins may delete anyone's, but only edit their own).
export async function editThreadComment(experienceId: string, id: string, text: string) {
	if (!UUID.test(id)) return { ok: false, message: "Something went wrong." };
	const c = await ctx(experienceId);
	if (!(await canWrite(experienceId, c))) return { ok: false, message: "You can't edit comments here." };
	const body = String(text ?? "").trim().slice(0, 1000);
	if (!body) return { ok: false, message: "A comment can't be empty." };
	const rows: any[] | null = await sb(
		`announcement_comments?id=eq.${enc(id)}&experience_id=eq.${enc(experienceId)}&select=id,user_id&limit=1`,
	).catch(() => null);
	const row = rows?.[0];
	if (!row) return { ok: false, message: "This comment no longer exists." };
	if (row.user_id !== c.userId) return { ok: false, message: "You can only edit your own comments." };
	const edited_at = new Date().toISOString();
	try {
		await sb(`announcement_comments?id=eq.${enc(id)}`, { method: "PATCH", body: JSON.stringify({ body, edited_at }) });
		return { ok: true, body, edited_at };
	} catch {
		try {
			await sb(`announcement_comments?id=eq.${enc(id)}`, { method: "PATCH", body: JSON.stringify({ body }) });
			return { ok: true, body, edited_at };
		} catch {
			return { ok: false, message: "Could not save your edit." };
		}
	}
}

export async function likeThreadComment(experienceId: string, id: string) {
	if (!UUID.test(id)) return { ok: false };
	const c = await ctx(experienceId);
	if (!(await canWrite(experienceId, c))) return { ok: false };
	if (!claim(`cl:${c.userId}`, 400)) return { ok: false };
	try {
		const filter = `comment_id=eq.${enc(id)}&user_id=eq.${enc(c.userId)}`;
		const have: any[] | null = await sb(`comment_likes?${filter}&select=comment_id&limit=1`);
		let liked: boolean;
		if (have && have.length) {
			await sb(`comment_likes?${filter}`, { method: "DELETE" });
			liked = false;
		} else {
			await sb("comment_likes?on_conflict=comment_id,user_id", {
				method: "POST",
				headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
				body: JSON.stringify({ comment_id: id, user_id: c.userId, experience_id: experienceId }),
			});
			liked = true;
		}
		const n: any[] | null = await sb(`comment_likes?comment_id=eq.${enc(id)}&select=user_id&limit=5000`);
		return { ok: true, liked, likes: n?.length ?? 0 };
	} catch {
		return { ok: false };
	}
}