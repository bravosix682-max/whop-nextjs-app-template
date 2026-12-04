// @ts-nocheck
"use client";

import { useState } from "react";
import { Avatar } from "./avatar";
import { G } from "./glyphs";
import { PostDialog } from "./post-dialog";
import { ShareMenu } from "./share-menu";

export function PostItem(p: any) {
	const [open, setOpen] = useState(!!p.openInitially);
	const [focus, setFocus] = useState(false);
	const [count, setCount] = useState(p.commentCount);
	const show = (f = false) => {
		setFocus(f);
		setOpen(true);
	};
	const canComment = p.enabled && !p.restricted;

	return (
		<article className={`an-post${p.flat ? " flat" : " an-card"}`} id={`post-${p.id}`}>
			<div className="an-post-grid">
				<Avatar url={p.author.avatar} size={p.flat ? 40 : 44} label={p.author.name} />
				<div className="an-post-col">
					<div className="an-post-head">
						<div className="an-post-who">
							<b>{p.author.name}</b>
							{p.author.handle ? <span className="an-muted">@{p.author.handle}</span> : null}
							<span className="an-muted">· {p.timeLabel}</span>
						</div>
						<div className="an-post-tools">
							{p.adminActions}
							{!p.flat && <ShareMenu url={p.shareUrl} title={p.shareTitle} />}
						</div>
					</div>
					{p.tags}
					<button type="button" className="an-post-title" onClick={() => show(false)}>
						{p.title}
					</button>
					{p.body}
					{p.attachments}
					{p.extras}
					{p.translate}
					<div className="an-post-actions">
						<button type="button" className="an-act" onClick={() => show(false)} aria-label="Open comments">
							<G name="comment" size={18} /> {count}
						</button>
						{p.reactions}
						<span className="an-act static" title="Views">
							<G name="eye" size={18} /> {p.stats.views}
						</span>
						{p.flat && (
							<span className="an-act-end">
								<ShareMenu url={p.shareUrl} title={p.shareTitle} />
							</span>
						)}
					</div>
					{p.latest && (
						<button type="button" className="an-latest" onClick={() => show(false)} aria-label="Open all comments">
							<Avatar url={p.latest.avatar} size={30} label={p.latest.name} />
							<span className="an-latest-main">
								<span className="an-latest-meta">
									<b>{p.latest.name}</b>
									{p.latest.handle ? <span className="an-muted">@{p.latest.handle}</span> : null}
									<span className="an-muted">· {p.latest.when}</span>
								</span>
								<span className="an-latest-text">{p.latest.body}</span>
							</span>
						</button>
					)}
					{count > 1 && (
						<button type="button" className="an-viewall" onClick={() => show(false)}>
							View all {count} comments
						</button>
					)}
					{canComment && (
						<button type="button" className="an-addcomment" onClick={() => show(true)}>
							<Avatar url={p.me?.avatar} size={30} label={p.me?.name} />
							<span>Write a comment...</span>
						</button>
					)}
				</div>
			</div>
			{open && (
				<PostDialog
					postId={p.id}
					onClose={() => setOpen(false)}
					author={p.author}
					timeLabel={p.timeLabel}
					title={p.title}
					tags={p.tags}
					translate={p.translate}
					body={p.body}
					attachments={p.attachments}
					extras={p.extras}
					reactions={p.reactions}
					stats={{ ...p.stats, comments: count }}
					shareUrl={p.shareUrl}
					shareTitle={p.shareTitle}
					thread={p.thread}
					enabled={p.enabled}
					restricted={p.restricted}
					focusComposer={focus}
					onCount={setCount}
				/>
			)}
		</article>
	);
}