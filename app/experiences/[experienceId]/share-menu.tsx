// @ts-nocheck
"use client";

import { useEffect, useState } from "react";
import { G } from "./glyphs";

export function ShareMenu({ url, title }: any) {
	const [open, setOpen] = useState(false);
	const [copied, setCopied] = useState(false);
	const [canNative, setCanNative] = useState(false);
	useEffect(() => {
		setCanNative(typeof navigator !== "undefined" && typeof navigator.share === "function");
	}, []);
	if (!url) return null;
	const u = encodeURIComponent(url);
	const t = encodeURIComponent(title || "Announcement");
	const targets: [string, string][] = [
		["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
		["Telegram", `https://t.me/share/url?url=${u}&text=${t}`],
		["X (Twitter)", `https://twitter.com/intent/tweet?text=${t}&url=${u}`],
		["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
		["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
		["Reddit", `https://www.reddit.com/submit?url=${u}&title=${t}`],
		["Email", `mailto:?subject=${t}&body=${u}`],
	];

	async function copy() {
		try {
			await navigator.clipboard.writeText(url);
		} catch {
			const ta = document.createElement("textarea");
			ta.value = url;
			ta.style.position = "fixed";
			ta.style.opacity = "0";
			document.body.appendChild(ta);
			ta.select();
			try {
				document.execCommand("copy");
			} catch {}
			ta.remove();
		}
		setCopied(true);
		setTimeout(() => setCopied(false), 1800);
	}

	return (
		<div className="an-pop-wrap">
			<button type="button" className="an-icon-act" aria-label="Share post" title="Share" onClick={() => setOpen(!open)}>
				<G name="share" size={18} />
			</button>
			{open && (
				<>
					<div className="an-backdrop" onClick={() => setOpen(false)} />
					<div className="an-pop wide right an-share">
						<div className="an-sheet-grip" />
						<div className="an-share-title">Share this post</div>
						<div className="an-share-link">
							<span className="an-share-url">{url}</span>
							<button type="button" className="an-share-copy" onClick={copy}>
								<G name={copied ? "check" : "link"} size={15} />
								{copied ? "Copied" : "Copy link"}
							</button>
						</div>
						<div className="an-list">
							{canNative && (
								<button
									type="button"
									className="an-list-item"
									onClick={() => {
										navigator.share({ title, url }).catch(() => {});
										setOpen(false);
									}}
								>
									Share via your device...
								</button>
							)}
							{targets.map(([name, href]) => (
								<a key={name} className="an-list-item" href={href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
									{name}
								</a>
							))}
						</div>
					</div>
				</>
			)}
		</div>
	);
}