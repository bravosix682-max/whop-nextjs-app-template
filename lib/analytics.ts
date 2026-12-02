// @ts-nocheck
const enc = encodeURIComponent;

export const KINDS = ["whop", "discord", "telegram", "push", "chat", "forum"];
export const KIND_LABEL = {
	whop: "Whop", discord: "Discord", telegram: "Telegram", push: "Push", chat: "Whop chat", forum: "Whop forum",
};
export const KIND_COLOR = {
	whop: "#ff5a1f", discord: "#5865f2", telegram: "#26a5e4", push: "#f5a524", chat: "#3ecf8e", forum: "#ec4899",
};

// reads a table in pages of 1000 rows (the database never returns more than that at once)
async function rows(path: string) {
	const out: any[] = [];
	for (let off = 0; off < 10000; off += 1000) {
		const res = await fetch(
			`${process.env.SUPABASE_URL}/rest/v1/${path}${path.includes("?") ? "&" : "?"}limit=1000&offset=${off}`,
			{ cache: "no-store", headers: { apikey: process.env.SUPABASE_SECRET_KEY } },
		);
		if (!res.ok) throw new Error(String(res.status));
		const page = (await res.json()) ?? [];
		out.push(...page);
		if (page.length < 1000) break;
	}
	return out;
}

const blank = () => ({ views: 0, reactions: 0, comments: 0, acks: 0, clicks: 0, sent: 0, failed: 0 });
const blankTotals = () => {
	const t: any = {};
	for (const k of KINDS) t[k] = blank();
	return t;
};

function kindOfLabel(label: string) {
	const l = String(label).toLowerCase();
	if (l.startsWith("discord")) return "discord";
	if (l.startsWith("telegram")) return "telegram";
	if (l.startsWith("whop chat")) return "chat";
	if (l.startsWith("whop forum")) return "forum";
	if (l.startsWith("email")) return "email";
	return "push";
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export async function loadAnalytics(experienceId: string, posts: any[], days: number, channelRows: any[]) {
	const DAY = 86400000;
	const now = Date.now();
	const today = day(now);
	const dayList: string[] = [];
	for (let i = days - 1; i >= 0; i--) dayList.push(day(now - i * DAY));
	const curFrom = dayList[0];
	const prevFrom = day(now - (2 * days - 1) * DAY);
	const s = enc(new Date(`${prevFrom}T00:00:00Z`).toISOString());
	const warnings: string[] = [];
	const ids = posts.map((p) => p.id).slice(0, 80);
	const inList = ids.length ? `announcement_id=in.(${ids.join(",")})` : "";

	const safe = async (label: string, path: string) => {
		if (!inList && label !== "deliveries") return [];
		try {
			return await rows(path);
		} catch {
			warnings.push(label);
			return [];
		}
	};

	const [views, reactions, comments, acks, clicks, logs] = await Promise.all([
		safe("views", `announcement_views?${inList}&viewed_at=gte.${s}&select=announcement_id,viewed_at&order=viewed_at.desc`),
		safe("reactions", `announcement_reactions?${inList}&created_at=gte.${s}&select=announcement_id,created_at&order=created_at.desc`),
		safe("comments", `announcement_comments?${inList}&created_at=gte.${s}&select=announcement_id,created_at&order=created_at.desc`),
		safe("confirmations", `announcement_acks?${inList}&acked_at=gte.${s}&select=announcement_id,acked_at&order=acked_at.desc`),
		safe("click tracking", `click_events?${inList}&created_at=gte.${s}&select=announcement_id,kind,created_at&order=created_at.desc`),
		safe("deliveries", `delivery_log?experience_id=eq.${enc(experienceId)}&created_at=gte.${s}&select=announcement_id,channel,ok,detail,created_at&order=created_at.desc`),
	]);

	const totals = blankTotals();
	const prevTotals = blankTotals();
	const perDay: Record<string, any> = {};
	const perPost: Record<string, any> = {};
	for (const d of dayList) perDay[d] = {};

	const bump = (iso: string, kind: string, metric: string, postId?: string) => {
		const d = String(iso).slice(0, 10);
		const k = KINDS.includes(kind) ? kind : "whop";
		if (d >= curFrom && d <= today) {
			totals[k][metric] += 1;
			perDay[d] = perDay[d] ?? {};
			perDay[d][k] = perDay[d][k] ?? blank();
			perDay[d][k][metric] += 1;
			if (postId) {
				perPost[postId] = perPost[postId] ?? {};
				perPost[postId][k] = perPost[postId][k] ?? blank();
				perPost[postId][k][metric] += 1;
			}
		} else if (d >= prevFrom && d < curFrom) {
			prevTotals[k][metric] += 1;
		}
	};

	for (const r of views) bump(r.viewed_at, "whop", "views", r.announcement_id);
	for (const r of reactions) bump(r.created_at, "whop", "reactions", r.announcement_id);
	for (const r of comments) bump(r.created_at, "whop", "comments", r.announcement_id);
	for (const r of acks) bump(r.acked_at, "whop", "acks", r.announcement_id);
	for (const r of clicks) bump(r.created_at, r.kind === "app" ? "whop" : r.kind, "clicks", r.announcement_id);
	const curLogs: any[] = [];
	for (const l of logs) {
		const kk = kindOfLabel(l.channel);
		if (kk === "email") continue;
		bump(l.created_at, kk, l.ok ? "sent" : "failed", l.announcement_id ?? undefined);
		if (String(l.created_at).slice(0, 10) >= curFrom) curLogs.push(l);
	}

	const inCur = (iso: string) => {
		const d = String(iso).slice(0, 10);
		return d >= curFrom && d <= today;
	};
	const inPrev = (iso: string) => {
		const d = String(iso).slice(0, 10);
		return d >= prevFrom && d < curFrom;
	};
	const published = posts.filter((p) => inCur(p.publish_at)).length;
	const prevPublished = posts.filter((p) => inPrev(p.publish_at)).length;

	const kindById: Record<string, string> = {};
	for (const c of channelRows) kindById[c.id] = c.kind;
	const pending: Record<string, number> = {};
	for (const p of posts) {
		const d: any = p.deliver;
		if (!d || p.delivered_at) continue;
		const add = (k: string) => (pending[k] = (pending[k] ?? 0) + 1);
		if (d.push) add("push");
		if (d.chat) add("chat");
		if (d.forum) add("forum");
		for (const id of d.channelIds ?? []) if (kindById[id]) add(kindById[id]);
	}

	return { days, dayList, curFrom, today, totals, prevTotals, perDay, perPost, logs: curLogs, pending, warnings, published, prevPublished };
}