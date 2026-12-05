// @ts-nocheck
"use client";

import { useEffect, useState } from "react";
import { Avatar } from "./avatar";
import { Thread } from "./comment-thread";
import { G } from "./glyphs";
import { ShareMenu } from "./share-menu";

// The dedicated screen for one announcement: the post on top, every comment below.
export function PostDialog({
	postId, onClose, author, timeLabel, title, tags, translate, body, attachments, extras, reactions,
	stats, shareUrl, shareTitle, thread, enabled, restricted, focusComposer, onCount,
}: any) {
	const [count, setCount] = useState(stats.comments);

	useEffect(() => {
		const key = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		document.addEventListener("keydown", key);
		const prev = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		// the phone's Back button closes this screen instead of leaving the page
		let popped = false;
		try {
			window.history.pushState({ __NA: true, anDlg: true }, "");
		} catch {}
		const onPop = () => {
			popped = true;
			onClose();
		};
		window.addEventListener("popstate", onPop);
		return () => {
			document.removeEventListener("keydown", key);
			document.body.style.overflow = prev;
			window.removeEventListener("popstate", onPop);
			if (!popped) {
				try {
					if (window.history.state && window.history.state.anDlg) window.history.back();
				} catch {}
			}
		};
	}, []);

	const engagement = stats.views > 0 ? Math.min(100, ((stats.reactions + count) / stats.views) * 100) : 0;

	return (
		<div className="an-dlg-overlay" onClick={onClose}>
			<div className="an-dlg" role="dialog" aria-modal="true" aria-label="Post" onClick={(e) => e.stopPropagation()}>
				<div className="an-dlg-bar">
					<b>Post</b>
					<div className="an-dlg-tools">
						<ShareMenu url={shareUrl} title={shareTitle} />
						<button type="button" className="an-icon-act" aria-label="Close" onClick={onClose}>
							<G name="x" size={20} />
						</button>
					</div>
				</div>
				<div className="an-dlg-scroll">
					<div className="an-dlg-body">
						<div className="an-dlg-author">
							<Avatar url={author.avatar} size={44} label={author.name} />
							<div>
								<b>{author.name}</b>
								<span className="an-dlg-time">{timeLabel}</span>
							</div>
						</div>
						{tags}
						<h2 className="an-dlg-title">{title}</h2>
						{body}
						{attachments}
						{extras}
						{translate}
						<div className="an-dlg-react">{reactions}</div>
						<div className="an-dlg-stats">
							<span><G name="eye" size={15} /> <b>{stats.views}</b> views</span>
							<span><G name="comment" size={15} /> <b>{count}</b> comments</span>
							<span><G name="heart" size={15} /> <b>{stats.reactions}</b> reactions</span>
							<span className="an-dlg-eng">{engagement.toFixed(1)}%</span>
						</div>
					</div>
					<Thread
						postId={postId}
						enabled={enabled}
						restricted={restricted}
						autoFocus={focusComposer}
						onCount={(n: number) => {
							setCount(n);
							if (onCount) onCount(n);
						}}
						{...thread}
					/>
				</div>
			</div>
		</div>
	);
}