// @ts-nocheck
"use client";

import { useState } from "react";
import { G } from "./glyphs";

// Tap Share -> the phone's own share sheet opens (WhatsApp, Messages, Quick Share and so on).
// Where a phone or browser doesn't allow that, a small dialog with the link and a Copy button opens instead.
export function ShareMenu({ url, title }: any) {
	const [open, setOpen] = useState(false);
	const [copied, setCopied] = useState(false);
	if (!url) return null;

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

	async function share() {
		const data = { title: title || "Announcement", text: title || "Announcement", url };
		try {
			if (typeof navigator !== "undefined" && typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data))) {
				await navigator.share(data);
				return;
			}
		} catch (e: any) {
			if (e && e.name === "AbortError") return; // the person closed the sheet
		}
		setOpen(true);
	}

	return (
		<div className="an-pop-wrap">
			<button type="button" className="an-icon-act" aria-label="Share post" title="Share" onClick={share}>
				<G name="share" size={18} />
			</button>
			{open && (
				<>
					<div className="an-backdrop" onClick={() => setOpen(false)} />
					<div className="an-pop wide right an-share" role="dialog" aria-label="Share this post">
						<div className="an-sheet-grip" />
						<div className="an-share-title">Share this post</div>
						<div className="an-share-link">
							<span className="an-share-url">{url}</span>
							<button type="button" className="an-share-copy" onClick={copy}>
								<G name={copied ? "check" : "link"} size={15} />
								{copied ? "Copied" : "Copy link"}
							</button>
						</div>
						<p className="an-muted an-share-hint">Paste the link anywhere to share this post.</p>
					</div>
				</>
			)}
		</div>
	);
}