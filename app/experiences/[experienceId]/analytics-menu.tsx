// @ts-nocheck
"use client";

import Link from "next/link";
import { useState } from "react";
import { G } from "./glyphs";

// A dropdown that closes when you tap anywhere outside it, and becomes a bottom sheet on phones.
export function AnaMenu({ label, items }: any) {
	const [open, setOpen] = useState(false);
	return (
		<div className="an-pop-wrap">
			<button type="button" className={`an-dd-btn${open ? " open" : ""}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
				{label}
				<G name="chevron" size={14} />
			</button>
			{open && (
				<>
					<div className="an-backdrop" onClick={() => setOpen(false)} />
					<div className="an-pop" role="menu">
						<div className="an-sheet-grip" />
						<div className="an-list">
							{items.map(([text, href, on]: any) => (
								<Link key={text} href={href} prefetch={false} role="menuitem" className={`an-list-item${on ? " on" : ""}`} onClick={() => setOpen(false)}>
									{text}
								</Link>
							))}
						</div>
					</div>
				</>
			)}
		</div>
	);
}