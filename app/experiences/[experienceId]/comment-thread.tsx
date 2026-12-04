// @ts-nocheck
"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Avatar } from "./avatar";
import { G } from "./glyphs";

const EMOJI =
	"😀 😂 🤣 😊 😍 🥰 😎 🤩 🥳 😮 😢 😭 😡 🙏 👍 👎 👏 🙌 💪 🔥 ✨ 🎉 🏆 💯 ❤️ 🧡 💛 💚 💙 💜 🤝 👀 ✅ ❌ ⭐ 🚀 💡 💰 🎯 🙂 😉 🤔 😅 😴 🤯 ⚡ 🌟 ❗ ❓".split(
		" ",
	);

function ago(iso: string) {
	const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
	if (m < 1) return "just now";
	if (m < 60) return `${m}m ago`;
	const h = Math.floor(m / 60);
	if (h < 24) return `${h}h ago`;
	const d = Math.floor(h / 24);
	if (d < 30) return `${d}d ago`;
	if (d < 365) return `${Math.floor(d / 30)}mo ago`;
	return `${Math.floor(d / 365)}y ago`;
}

function Text({ body }: { body: string }) {
	const parts = String(body).split(/(^|\s)(@[A-Za-z0-9_.]{2,32})/g);
	const out: any[] = [];
	for (let i = 0; i < parts.length; i += 3) {
		out.push(parts[i]);
		if (parts[i + 1]) out.push(parts[i + 1]);
		if (parts[i + 2]) out.push(<span key={i} className="an-mention">{parts[i + 2]}</span>);
	}
	return <p className="an-ct-text">{out}</p>;
}

export function Thread({ postId, enabled, restricted, load, onAdd, onEdit, onDelete, onLike, onCount, autoFocus }: any) {
	const [data, setData] = useState<any>(null);
	const [err, setErr] = useState("");
	const [sort, setSort] = useState("top");
	const [sortOpen, setSortOpen] = useState(false);
	const [text, setText] = useState("");
	const [caret, setCaret] = useState(0);
	const [replyTo, setReplyTo] = useState<any>(null);
	const [editing, setEditing] = useState<any>(null);
	const [menu, setMenu] = useState("");
	const [confirm, setConfirm] = useState("");
	const [open, setOpen] = useState<Record<string, boolean>>({});
	const [emoji, setEmoji] = useState(false);
	const [msg, setMsg] = useState("");
	const [pending, start] = useTransition();
	const ta = useRef<HTMLTextAreaElement>(null);

	useEffect(() => {
		let live = true;
		load(postId)
			.then((r: any) => {
				if (!live) return;
				if (r?.ok) setData(r);
				else setErr(r?.error || "Could not load comments.");
			})
			.catch(() => live && setErr("Could not load comments."));
		return () => {
			live = false;
		};
	}, [postId]);

	useEffect(() => {
		if (autoFocus && data) ta.current?.focus();
	}, [autoFocus, !!data]);

	const comments: any[] = data?.comments ?? [];
	useEffect(() => {
		if (data && onCount) onCount(comments.length);
	}, [comments.length]);

	const tops = useMemo(() => {
		const t = comments.filter((c) => !c.parent_id);
		return sort === "top"
			? t.sort((a, b) => b.likes - a.likes || +new Date(b.created_at) - +new Date(a.created_at))
			: t.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
	}, [comments, sort]);
	const repliesOf = (id: string) => comments.filter((c) => c.parent_id === id);
	const me = data?.me;

	// @mention suggestions
	const tag = text.slice(0, caret).match(/(^|\s)@([A-Za-z0-9_.]*)$/);
	const suggestions = tag
		? (data?.people ?? [])
				.filter((p: any) => `${p.handle} ${p.name}`.toLowerCase().includes(tag[2].toLowerCase()))
				.slice(0, 6)
		: [];

	function pickMention(p: any) {
		const before = text.slice(0, caret).replace(/@([A-Za-z0-9_.]*)$/, `@${p.handle} `);
		setText(before + text.slice(caret));
		requestAnimationFrame(() => {
			ta.current?.focus();
			ta.current?.setSelectionRange(before.length, before.length);
			setCaret(before.length);
		});
	}

	function addEmoji(e: string) {
		const el = ta.current;
		const s = el ? (el.selectionStart ?? text.length) : text.length;
		const en = el ? (el.selectionEnd ?? s) : s;
		setText((t) => (t.slice(0, s) + e + t.slice(en)).slice(0, 1000));
		setEmoji(false);
		requestAnimationFrame(() => {
			el?.focus();
			el?.setSelectionRange(s + e.length, s + e.length);
		});
	}

	function startReply(c: any) {
		const parent = c.parent_id ?? c.id;
		setReplyTo({ id: parent, name: c.name, handle: c.handle });
		setOpen((o) => ({ ...o, [parent]: true }));
		setText((t) => (c.handle && !t.includes(`@${c.handle}`) ? `@${c.handle} ${t}` : t));
		setMenu("");
		setTimeout(() => ta.current?.focus(), 30);
	}

	function send() {
		const body = text.trim();
		if (!body || pending) return;
		setMsg("");
		const pid = replyTo?.id ?? null;
		start(async () => {
			const r = await onAdd(postId, body, pid);
			if (r?.ok && r.comment) {
				setData((d: any) => ({ ...d, comments: [...d.comments, r.comment] }));
				setText("");
				setReplyTo(null);
				if (pid) setOpen((o) => ({ ...o, [pid]: true }));
				if (r.warning) setMsg(r.warning);
			} else setMsg(r?.message ?? "Could not post your comment.");
		});
	}

	function like(c: any) {
		if (restricted) return;
		const patch = (liked: boolean, likes: number) =>
			setData((d: any) => ({ ...d, comments: d.comments.map((x: any) => (x.id === c.id ? { ...x, liked, likes } : x)) }));
		patch(!c.liked, Math.max(0, c.likes + (c.liked ? -1 : 1)));
		start(async () => {
			const r = await onLike(c.id);
			if (r?.ok) patch(r.liked, r.likes);
			else patch(c.liked, c.likes);
		});
	}

	function saveEdit() {
		const body = editing.text.trim();
		if (!body) return;
		start(async () => {
			const r = await onEdit(editing.id, body);
			if (r?.ok) {
				setData((d: any) => ({
					...d,
					comments: d.comments.map((x: any) => (x.id === editing.id ? { ...x, body: r.body, edited_at: r.edited_at } : x)),
				}));
				setEditing(null);
			} else setMsg(r?.message ?? "Could not save your edit.");
		});
	}

	function remove(c: any) {
		start(async () => {
			const e = await onDelete(c.id);
			if (e) setMsg(e);
			else setData((d: any) => ({ ...d, comments: d.comments.filter((x: any) => x.id !== c.id && x.parent_id !== c.id) }));
			setConfirm("");
		});
	}

	const canWrite = enabled && !restricted;

	function Item({ c, reply }: any) {
		const mine = me && c.user_id === me.id;
		const canDelete = mine || me?.admin;
		const isEditing = editing?.id === c.id;
		return (
			<div className={`an-ct-item${reply ? " reply" : ""}`}>
				<Avatar url={c.avatar} size={reply ? 28 : 40} label={c.name} />
				<div className="an-ct-main">
					<div className="an-ct-meta">
						<b>{c.name}</b>
						{c.handle ? <span className="an-muted">@{c.handle}</span> : null}
						<span className="an-muted">· {ago(c.created_at)}</span>
						{c.edited_at ? <span className="an-muted">(edited)</span> : null}
						{canWrite || canDelete ? (
							<div className="an-pop-wrap an-ct-more">
								<button type="button" className="an-icon-act sm" aria-label="More options" onClick={() => setMenu(menu === c.id ? "" : c.id)}>
									<G name="more" size={16} />
								</button>
								{menu === c.id && (
									<>
										<div className="an-backdrop" onClick={() => setMenu("")} />
										<div className="an-pop right an-ct-menu">
											<div className="an-sheet-grip" />
											<div className="an-list">
												{canWrite && (
													<button type="button" className="an-list-item an-item-icon" onClick={() => startReply(c)}>
														<G name="reply" size={16} /> Reply
													</button>
												)}
												{mine && canWrite && (
													<button type="button" className="an-list-item an-item-icon" onClick={() => { setEditing({ id: c.id, text: c.body }); setMenu(""); }}>
														<G name="pencil" size={16} /> Edit
													</button>
												)}
												{canDelete && (
													<button type="button" className="an-list-item an-item-icon bad" onClick={() => { setConfirm(c.id); setMenu(""); }}>
														<G name="trash" size={16} /> Delete
													</button>
												)}
											</div>
										</div>
									</>
								)}
							</div>
						) : null}
					</div>

					{isEditing ? (
						<div className="an-ct-edit">
							<textarea
								value={editing.text}
								maxLength={1000}
								autoFocus
								rows={2}
								onChange={(e) => setEditing({ ...editing, text: e.target.value })}
								onKeyDown={(e) => {
									if (e.key === "Escape") setEditing(null);
									if (e.key === "Enter" && !e.shiftKey) {
										e.preventDefault();
										saveEdit();
									}
								}}
							/>
							<div className="an-ct-edit-row">
								<button type="button" className="an-link-btn" onClick={() => setEditing(null)}>Cancel</button>
								<button type="button" className="an-btn sm" disabled={pending || !editing.text.trim()} onClick={saveEdit}>Save</button>
							</div>
						</div>
					) : (
						<Text body={c.body} />
					)}

					{confirm === c.id && (
						<div className="an-ct-confirm">
							<span>Delete this comment{!c.parent_id ? " and its replies" : ""}?</span>
							<button type="button" className="an-link-btn" onClick={() => setConfirm("")}>Cancel</button>
							<button type="button" className="an-btn danger sm" disabled={pending} onClick={() => remove(c)}>Delete</button>
						</div>
					)}

					{!isEditing && (
						<div className="an-ct-actions">
							<button type="button" className={`an-ct-act${c.liked ? " on" : ""}`} onClick={() => like(c)} aria-pressed={!!c.liked} aria-label="Like comment" disabled={!!restricted}>
								<G name="heart" size={16} fill={!!c.liked} />
								{c.likes > 0 ? <span>{c.likes}</span> : null}
							</button>
							{canWrite && (
								<button type="button" className="an-ct-act" onClick={() => startReply(c)}>
									<G name="reply" size={15} /> Reply
								</button>
							)}
						</div>
					)}
				</div>
			</div>
		);
	}

	return (
		<section className="an-ct">
			<div className="an-ct-head">
				<span className="an-ct-title">
					<G name="comment" size={16} /> COMMENTS <span className="an-muted">({comments.length})</span>
				</span>
				{comments.length > 1 && (
					<div className="an-pop-wrap">
						<button type="button" className="an-ct-sort" onClick={() => setSortOpen(!sortOpen)}>
							Sort by: {sort === "top" ? "Top" : "Newest"} <G name="chevron" size={13} />
						</button>
						{sortOpen && (
							<>
								<div className="an-backdrop" onClick={() => setSortOpen(false)} />
								<div className="an-pop right">
									<div className="an-sheet-grip" />
									<div className="an-list">
										{[["top", "Top comments"], ["newest", "Newest first"]].map(([k, label]) => (
											<button key={k} type="button" className={`an-list-item${sort === k ? " on" : ""}`} onClick={() => { setSort(k); setSortOpen(false); }}>
												{label}
											</button>
										))}
									</div>
								</div>
							</>
						)}
					</div>
				)}
			</div>

			<div className="an-ct-list">
				{err ? <p className="an-error">{err}</p> : null}
				{!data && !err ? <p className="an-muted">Loading comments...</p> : null}
				{data && comments.length === 0 ? <p className="an-muted">No comments yet. Be the first to comment.</p> : null}
				{tops.map((c) => {
					const rs = repliesOf(c.id);
					return (
						<div key={c.id} className="an-ct-thread">
							<Item c={c} />
							{rs.length > 0 && (
								<div className="an-ct-replies">
									<button type="button" className="an-ct-toggle" onClick={() => setOpen((o) => ({ ...o, [c.id]: !o[c.id] }))}>
										<G name="chevron" size={14} />
										{open[c.id] ? "Hide" : "View"} {rs.length} {rs.length === 1 ? "reply" : "replies"}
									</button>
									{open[c.id] && rs.map((r) => <Item key={r.id} c={r} reply />)}
								</div>
							)}
						</div>
					);
				})}
			</div>

			<div className="an-ct-composer">
				{msg ? <p className="an-error">{msg}</p> : null}
				{canWrite ? (
					<>
						{replyTo && (
							<div className="an-ct-replying">
								<span>
									Replying to <b>{replyTo.name}</b>
								</span>
								<button type="button" className="an-icon-act sm" aria-label="Cancel reply" onClick={() => { setReplyTo(null); setText((t) => t.replace(new RegExp(`^@${replyTo.handle}\\s`), "")); }}>
									<G name="x" size={14} />
								</button>
							</div>
						)}
						<div className="an-ct-row">
							<Avatar url={me?.avatar} size={36} label={me?.name} />
							<div className="an-ct-pill">
								<textarea
									ref={ta}
									rows={1}
									value={text}
									maxLength={1000}
									placeholder={replyTo ? "Write a reply..." : "Write a comment..."}
									onChange={(e) => {
										setText(e.target.value);
										setCaret(e.target.selectionStart ?? e.target.value.length);
										e.target.style.height = "auto";
										e.target.style.height = `${Math.min(120, e.target.scrollHeight)}px`;
									}}
									onKeyUp={(e: any) => setCaret(e.target.selectionStart ?? 0)}
									onClick={(e: any) => setCaret(e.target.selectionStart ?? 0)}
									onKeyDown={(e) => {
										if (e.key === "Enter" && !e.shiftKey) {
											e.preventDefault();
											if (suggestions.length) pickMention(suggestions[0]);
											else send();
										}
									}}
								/>
								<div className="an-pop-wrap">
									<button type="button" className="an-icon-act sm" title="Add emoji" onClick={() => setEmoji(!emoji)}>
										<G name="smile" size={19} />
									</button>
									{emoji && (
										<>
											<div className="an-backdrop" onClick={() => setEmoji(false)} />
											<div className="an-pop up wide right">
												<div className="an-sheet-grip" />
												<div className="an-emoji-grid">
													{EMOJI.map((e) => (
														<button key={e} type="button" onClick={() => addEmoji(e)}>{e}</button>
													))}
												</div>
											</div>
										</>
									)}
								</div>
								<button type="button" className="an-cm2-send" disabled={pending || !text.trim()} onClick={send} aria-label="Send comment">
									<G name="send" size={16} />
								</button>
							</div>
							{suggestions.length > 0 && (
								<div className="an-mention-list">
									{suggestions.map((p: any) => (
										<button key={p.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickMention(p)}>
											<Avatar url={p.avatar} size={24} label={p.name} />
											<span>{p.name}</span>
											<span className="an-muted">@{p.handle}</span>
										</button>
									))}
								</div>
							)}
						</div>
					</>
				) : !enabled ? (
					<p className="an-muted">Comments are turned off for this post.</p>
				) : (
					<p className="an-muted">You can't comment in this community.</p>
				)}
			</div>
		</section>
	);
}