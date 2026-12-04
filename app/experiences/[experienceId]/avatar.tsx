// @ts-nocheck
"use client";

import { useEffect, useRef, useState } from "react";

// Shows the person's own Whop profile picture. Only if the picture cannot load do we show a plain silhouette (never letters).
export function Avatar({ url, size = 36, label = "" }: any) {
	const [bad, setBad] = useState(false);
	const ref = useRef<HTMLImageElement>(null);
	// a picture that already failed before the page finished loading never fires onError, so check it here
	useEffect(() => {
		const el = ref.current;
		if (el && el.complete && el.naturalWidth === 0) setBad(true);
	}, [url]);
	const style = { width: size, height: size };
	if (!url || bad) {
		return (
			<span className="an-av an-av-blank" style={style} role="img" aria-label={label || "Profile picture"}>
				<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
					<circle cx="12" cy="9" r="4.2" />
					<path d="M3.5 21c.6-4.6 4.2-7 8.5-7s7.9 2.4 8.5 7z" />
				</svg>
			</span>
		);
	}
	return <img ref={ref} className="an-av" src={url} alt="" style={style} referrerPolicy="no-referrer" loading="lazy" onError={() => setBad(true)} />;
}
