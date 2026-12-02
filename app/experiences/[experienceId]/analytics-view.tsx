// @ts-nocheck
import Link from "next/link";
import { KIND_LABEL, KINDS, loadAnalytics } from "@/lib/analytics";
import { compact } from "@/lib/chart-math";
import { listChannels } from "@/lib/delivery-db";
import { FEATURES } from "@/lib/plans";
import { AnalyticsChart } from "./analytics-chart";
import { BrandIcon } from "./brand";
import { Icon } from "./icons";
import { ExportButton } from "./interactive";

const nf = (n: number) => Number(n).toLocaleString("en-US");
const rate = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
const p1 = (v: number | null) => (v === null ? "-" : `${v.toFixed(1).replace(/\.0$/, "")}%`);

function change(cur: number | null, prev: number | null, pts = false) {
	if (cur === null || prev === null) return { text: "-", dir: "flat" };
	if (pts) {
		const d = cur - prev;
		if (Math.abs(d) < 0.05) return { text: "0 pts", dir: "flat" };
		return { text: `${d > 0 ? "+" : ""}${d.toFixed(1)} pts`, dir: d > 0 ? "up" : "down" };
	}
	if (prev === 0) return cur > 0 ? { text: "New", dir: "up" } : { text: "-", dir: "flat" };
	const d = ((cur - prev) / prev) * 100;
	if (Math.abs(d) < 0.05) return { text: "0%", dir: "flat" };
	return { text: `${d > 0 ? "+" : ""}${d.toFixed(1)}%`, dir: d > 0 ? "up" : "down" };
}

function Kpi({ label, value, ch, hint }: any) {
	return (
		<div className="an-kpi">
			<span className="an-kpi-label">{label}</span>
			<b className="an-kpi-value">{value}</b>
			<span className={`an-delta ${ch.dir}`}>
				{ch.dir === "up" ? "▲ " : ch.dir === "down" ? "▼ " : ""}
				{ch.dir === "flat" ? "-" : ch.text}
				<small>{hint}</small>
			</span>
		</div>
	);
}

export async function AnalyticsView({ experienceId, posts, plan, searchParams }: any) {
	const sp: any = await searchParams;
	const range = [7, 14, 30, 90].includes(Number(sp?.range)) ? Number(sp.range) : 30;
	const ch = KINDS.includes(sp?.ch) ? sp.ch : "all";
	const postId = typeof sp?.post === "string" ? sp.post : "";
	const f = FEATURES[plan];
	const href = (o: any = {}) => {
		const q = { range, ch, post: postId, ...o };
		return `/experiences/${experienceId}?view=analytics&range=${q.range}&ch=${q.ch}${q.post ? `&post=${q.post}` : ""}`;
	};

	let data: any = null;
	try {
		data = await loadAnalytics(experienceId, posts, range, await listChannels(experienceId));
	} catch {
		return (
			<>
				<div className="an-head"><h1>Analytics</h1></div>
				<div className="an-card"><p className="an-error">Analytics could not load right now. Please reload in a moment.</p></div>
			</>
		);
	}

	const kinds = ch === "all" ? KINDS : [ch];
	const T = data.totals;
	const P = data.prevTotals;
	const mine = (tot: any, m: string) => kinds.reduce((n: number, k: string) => n + (tot[k]?.[m] ?? 0), 0);
	const engage = (tot: any) => mine(tot, "reactions") + mine(tot, "comments") + mine(tot, "acks") + mine(tot, "clicks");
	const views = mine(T, "views");
	const pViews = mine(P, "views");
	const engRate = rate(engage(T), views);
	const pEngRate = rate(engage(P), pViews);
	const sent = mine(T, "sent");
	const failed = mine(T, "failed");
	const delRate = rate(sent, sent + failed);
	const pDelRate = rate(mine(P, "sent"), mine(P, "sent") + mine(P, "failed"));

	const labels = data.dayList.map((d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }));
	const series = (ms: string[]) => data.dayList.map((d: string) => ms.reduce((n, m) => n + kinds.reduce((a: number, k: string) => a + (data.perDay[d]?.[k]?.[m] ?? 0), 0), 0));
	const tabs = [
		{ key: "reach", label: "Reach", mainLabel: "Views", main: series(["views"]), secondLabel: "Engagements", second: series(["reactions", "comments", "acks", "clicks"]) },
		{ key: "clicks", label: "Clicks", mainLabel: "Clicks", main: series(["clicks"]) },
		{ key: "reactions", label: "Reactions", mainLabel: "Reactions", main: series(["reactions"]) },
		{ key: "comments", label: "Comments", mainLabel: "Comments", main: series(["comments"]) },
	];

	// funnel: counted in announcements
	const inPeriod = (iso: string) => {
		const d = String(iso).slice(0, 10);
		return d >= data.curFrom && d <= data.today;
	};
	const periodPosts = posts.filter((p: any) => inPeriod(p.publish_at));
	const pm = (id: string, ms: string[]) => ms.reduce((n, m) => n + kinds.reduce((a: number, k: string) => a + (data.perPost[id]?.[k]?.[m] ?? 0), 0), 0);
	const fSent = periodPosts.length;
	const fDelivered = periodPosts.filter((p: any) => pm(p.id, ["sent"]) > 0).length;
	const fSeen = periodPosts.filter((p: any) => pm(p.id, ["views"]) > 0).length;
	const fEngaged = periodPosts.filter((p: any) => pm(p.id, ["reactions", "comments", "acks", "clicks"]) > 0).length;
	const stages = [["Sent", fSent], ["Delivered", fDelivered], ["Seen", fSeen], ["Engaged", fEngaged]];
	const widths = stages.map(([, v]: any) => Math.max(26, Math.min(100, fSent > 0 ? (v / fSent) * 100 : 26)));

	// top announcements
	const rows = posts
		.map((p: any) => {
			const v = pm(p.id, ["views"]);
			const e = pm(p.id, ["reactions", "comments", "acks", "clicks"]);
			return { p, v, e, rate: rate(e, v), score: v + e * 3 };
		})
		.filter((r: any) => r.score > 0)
		.sort((a: any, b: any) => b.score - a.score)
		.slice(0, 5);
	const maxRate = Math.max(1, ...rows.map((r: any) => r.rate ?? 0));
	const maxV = Math.max(1, ...rows.map((r: any) => r.v));

	// insight (only from real numbers)
	let insight = "Post a few announcements and your insights will show up here.";
	const worst = KINDS.filter((k) => T[k].failed > 0).sort((a, b) => T[b].failed - T[a].failed)[0];
	const clickTop = KINDS.filter((k) => T[k].clicks > 0).sort((a, b) => T[b].clicks - T[a].clicks)[0];
	const allSent = KINDS.reduce((n, k) => n + T[k].sent, 0);
	const allFailed = KINDS.reduce((n, k) => n + T[k].failed, 0);
	const vc = change(mine(T, "views"), pViews);
	if (allFailed > 0 && allFailed / Math.max(1, allSent + allFailed) >= 0.1) insight = `${Math.round((allFailed / (allSent + allFailed)) * 100)}% of deliveries failed, mostly on ${KIND_LABEL[worst]}. Check Settings, Recent deliveries.`;
	else if (clickTop) insight = `${KIND_LABEL[clickTop]} drives the most link clicks (${nf(T[clickTop].clicks)}) in this period.`;
	else if (vc.dir === "up" && vc.text !== "New" && views > 0) insight = `Views are ${vc.text.replace("+", "up ")} compared with the previous ${range} days.`;
	else if (views > 0) insight = `${nf(views)} views in the last ${range} days. Add a poll or an "I've read this" to get more people to respond.`;

	const sel = postId ? posts.find((p: any) => p.id === postId) : null;
	const selErrors = sel ? data.logs.filter((l: any) => l.announcement_id === sel.id && !l.ok) : [];
	const noData = views + engage(T) + sent + failed === 0;

	const csv = [
		["title", "published", "views", "reactions", "comments", "confirmed", "clicks", "deliveries_sent", "deliveries_failed"].join(","),
		...posts.map((p: any) => {
			const s = (m: string) => KINDS.reduce((n, k) => n + (data.perPost[p.id]?.[k]?.[m] ?? 0), 0);
			return [`"${String(p.title).replace(/"/g, '""')}"`, p.publish_at, s("views"), s("reactions"), s("comments"), s("acks"), s("clicks"), s("sent"), s("failed")].join(",");
		}),
	].join("\n");

	const rangeLabel = `Last ${range} days`;

	const body = (
		<>
			{data.warnings.length > 0 && (
				<div className="an-card an-warn">Some numbers could not be loaded ({data.warnings.join(", ")}). Everything else on this page is accurate.</div>
			)}
			{noData && <div className="an-card"><p className="an-muted">No views, reactions or deliveries recorded in this period yet. Your charts fill in as members respond and your posts go out.</p></div>}

			<div className="an-kpis2">
				<Kpi label="Total views" value={compact(views)} ch={change(views, pViews)} hint="vs previous period" />
				<Kpi label="Engagement rate" value={p1(engRate)} ch={change(engRate, pEngRate, true)} hint="vs previous period" />
				<Kpi label="Delivery rate" value={p1(delRate)} ch={change(delRate, pDelRate, true)} hint={`${nf(sent)} of ${nf(sent + failed)} sent`} />
				<Kpi label="Announcements sent" value={nf(data.published)} ch={change(data.published, data.prevPublished)} hint="vs previous period" />
			</div>

			<div className="an-ana-row">
				<div className="an-card an-ana-card">
					<div className="an-card-title"><h2>Reach &amp; engagement</h2><span className="an-chip-static">{rangeLabel}</span></div>
					<AnalyticsChart labels={labels} tabs={tabs} />
				</div>
				<div className="an-card an-ana-card">
					<div className="an-card-title"><h2>Audience funnel</h2><span className="an-chip-static">Announcements</span></div>
					<div className="an-funnel">
						{stages.map(([name, v]: any, i: number) => {
							const w = widths[i];
							const wn = i < stages.length - 1 ? widths[i + 1] : w * 0.62;
							const ins = Math.max(0, ((w - wn) / 2 / w) * 100);
							return (
								<div className="an-fstage" key={name}>
									<div className="an-ftrap-wrap">
										<div className={`an-ftrap${i === stages.length - 1 ? " last" : ""}`} style={{ width: `${w}%`, clipPath: `polygon(0 0, 100% 0, ${100 - ins}% 100%, ${ins}% 100%)` }} />
									</div>
									<div className="an-flabel"><span>{name}</span><b>{nf(v)}</b></div>
								</div>
							);
						})}
					</div>
				</div>
			</div>

			<div className="an-ana-row">
				<div className="an-ana-col">
					<div className="an-card an-ana-card">
						<div className="an-card-title"><h2>Platform performance</h2><span className="an-chip-static">{ch === "all" ? "All channels" : KIND_LABEL[ch]}</span></div>
						<div className="an-plat">
							{KINDS.map((k) => {
								const c = T[k];
								const whop = k === "whop";
								const r = whop ? rate(c.reactions + c.comments + c.acks + c.clicks, c.views) : rate(c.sent, c.sent + c.failed);
								return (
									<Link key={k} href={href({ ch: ch === k ? "all" : k })} prefetch={false} className={`an-plat-col${ch === k ? " on" : ""}`}>
										<div className="an-plat-name"><BrandIcon kind={k} size={16} /> {KIND_LABEL[k]}</div>
										{whop ? (
											<>
												<div className="an-plat-line"><span>Posts</span><b>{nf(data.published)}</b></div>
												<div className="an-plat-line"><span>Views</span><b>{compact(c.views)}</b></div>
												<div className="an-plat-line"><span>Engagement rate</span><b>{p1(r)}</b></div>
											</>
										) : (
											<>
												<div className="an-plat-line"><span>Sent</span><b>{nf(c.sent)}</b></div>
												<div className="an-plat-line"><span>Clicks</span><b>{nf(c.clicks)}</b></div>
												<div className="an-plat-line"><span>Delivery rate</span><b>{p1(r)}</b></div>
											</>
										)}
										<div className="an-plat-bar"><i style={{ width: `${Math.max(r ? 4 : 0, Math.min(100, r ?? 0))}%` }} /></div>
									</Link>
								);
							})}
						</div>
					</div>
					<div className="an-insight"><span className="an-insight-ico"><Icon name="chart" size={16} /></span><span>{insight}</span></div>
				</div>
				<div className="an-card an-ana-card">
					<div className="an-card-title"><h2>Top announcements</h2></div>
					{rows.length === 0 ? (
						<p className="an-muted">Nothing to rank yet.</p>
					) : (
						rows.map((r: any, i: number) => {
							const fill = rows.every((x: any) => x.rate === null) ? (r.v / maxV) * 100 : ((r.rate ?? 0) / maxRate) * 100;
							return (
								<Link key={r.p.id} href={href({ post: r.p.id === postId ? "" : r.p.id })} prefetch={false} className={`an-top2${r.p.id === postId ? " on" : ""}`}>
									<span className="an-rank">{i + 1}</span>
									<div className="an-top2-main">
										<b className="an-top2-title">{r.p.title}</b>
										<span className="an-muted">{compact(r.v)} views &nbsp; {p1(r.rate)} engagement</span>
									</div>
									<div className="an-top2-bar"><i style={{ width: `${Math.max(8, fill)}%` }}><em>{p1(r.rate)}</em></i></div>
								</Link>
							);
						})
					)}
				</div>
			</div>

			{sel && (
				<div className="an-card an-ana-card">
					<div className="an-card-title"><h2>{sel.title}</h2><Link href={href({ post: "" })} prefetch={false} className="an-link-btn">Close</Link></div>
					<p className="an-muted">Published {new Date(sel.publish_at).toUTCString().slice(0, 22)} UTC. Counts below are for the last {range} days.</p>
					<div className="an-plat">
						{KINDS.map((k) => {
							const c = data.perPost[sel.id]?.[k] ?? {};
							const whop = k === "whop";
							const status = whop ? "Posted" : c.failed ? "Failed" : c.sent ? "Delivered" : "Not sent";
							return (
								<div key={k} className="an-plat-col static">
									<div className="an-plat-name"><BrandIcon kind={k} size={16} /> {KIND_LABEL[k]}</div>
									<div className="an-plat-line"><span>Status</span><b className={status === "Failed" ? "bad" : status === "Not sent" ? "" : "ok"}>{status}</b></div>
									<div className="an-plat-line"><span>Clicks</span><b>{nf(c.clicks ?? 0)}</b></div>
									{whop && <div className="an-plat-line"><span>Views</span><b>{nf(c.views ?? 0)}</b></div>}
									{whop && <div className="an-plat-line"><span>Reactions</span><b>{nf(c.reactions ?? 0)}</b></div>}
									{whop && <div className="an-plat-line"><span>Comments</span><b>{nf(c.comments ?? 0)}</b></div>}
								</div>
							);
						})}
					</div>
					{selErrors.length > 0 && (
						<div style={{ marginTop: 12 }}>
							{selErrors.map((l: any, i: number) => <p key={i} className="an-error"><b>{l.channel}:</b> {l.detail}</p>)}
						</div>
					)}
				</div>
			)}
		</>
	);

	const menu = (label: string, items: [string, string, boolean][]) => (
		<details className="an-dd">
			<summary>{label}<Icon name="chevron" size={12} /></summary>
			<div className="an-dd-menu">
				{items.map(([text, to, on]) => (
					<Link key={text} href={to} prefetch={false} className={on ? "on" : ""}>{text}</Link>
				))}
			</div>
		</details>
	);

	return (
		<div className="an-ana">
			<div className="an-ana-head">
				<div className="an-head">
					<h1>Analytics</h1>
					<p className="an-muted">Understand how your community responds across every channel</p>
				</div>
				<div className="an-ana-tools">
					{menu(rangeLabel, [[`Last 7 days`, href({ range: 7 }), range === 7], [`Last 14 days`, href({ range: 14 }), range === 14], [`Last 30 days`, href({ range: 30 }), range === 30], [`Last 90 days`, href({ range: 90 }), range === 90]])}
					{menu(ch === "all" ? "All channels" : KIND_LABEL[ch], [["All channels", href({ ch: "all" }), ch === "all"], ...KINDS.map((k): [string, string, boolean] => [KIND_LABEL[k], href({ ch: k }), ch === k])])}
					{f.csvExport ? (
						<ExportButton csv={csv} filename="announcements.csv" />
					) : (
						<span className="an-badge"><Icon name="lock" size={11} /> Export report · Business</span>
					)}
				</div>
			</div>
			{f.fullAnalytics ? body : (
				<div className="an-lockwrap">
					<div className="blur">{body}</div>
					<div className="an-lockover">
						<Icon name="lock" size={22} />
						<span>Charts and platform breakdowns are on Pro</span>
						<Link href={`/experiences/${experienceId}?view=plans`} prefetch={false} className="an-btn">See plans</Link>
					</div>
				</div>
			)}
		</div>
	);
}