// @ts-nocheck
import { cached, forget } from "./cache";
import { whopsdk } from "./whop-sdk";

export type Card = { id: string; name: string; handle: string; avatar: string };

// A person's name, @handle and Whop profile picture, exactly as Whop has them.
// Whop always returns a picture URL (a generated one when the person has not set one).
export async function userCard(userId: string): Promise<Card> {
	const fallback = { id: userId, name: "Member", handle: "", avatar: "" };
	if (!userId) return fallback;
	const key = `card:${userId}`;
	try {
		return await cached(key, 600_000, async () => {
			const u: any = await whopsdk.users.retrieve(userId);
			return {
				id: userId,
				name: String(u?.name ?? u?.username ?? "Member"),
				handle: String(u?.username ?? ""),
				avatar: String(u?.profile_picture?.url ?? u?.profile_pic_url ?? ""),
			};
		});
	} catch {
		forget(key);
		return fallback;
	}
}

export async function userCards(ids: string[]): Promise<Record<string, Card>> {
	const uniq = [...new Set((ids ?? []).filter(Boolean))].slice(0, 150);
	const out: Record<string, Card> = {};
	let next = 0;
	const worker = async () => {
		while (next < uniq.length) {
			const id = uniq[next++];
			out[id] = await userCard(id);
		}
	};
	await Promise.all(Array.from({ length: Math.min(8, uniq.length) }, worker));
	return out;
}