// @ts-nocheck
"use client";

import { useState } from "react";
import { G } from "./glyphs";
import { useThemeMode } from "./shell";

// The only extra control members get: a small appearance switch (System / Light / Dark).
export function ThemePill() {
	const { mode, setMode } = useThemeMode();
	const [open, setOpen] = useState(false);
	const opts: [string, string, string][] = [
		["system", "System", "monitor"],
		["light", "Light", "sun"],
		["dark", "Dark", "moon"],
	];
	return (
		<div className="an-theme-pill an-pop-wrap">
			<button type="button" className="an-icon-act" aria-label="Appearance" title="Appearance" onClick={() => setOpen(!open)}>
				<G name={mode === "light" ? "sun" : mode === "dark" ? "moon" : "monitor"} size={18} />
			</button>
			{open && (
				<>
					<div className="an-backdrop" onClick={() => setOpen(false)} />
					<div className="an-pop right">
						<div className="an-sheet-grip" />
						<div className="an-list">
							{opts.map(([v, label, icon]) => (
								<button
									key={v}
									type="button"
									className={`an-list-item an-item-icon${mode === v ? " on" : ""}`}
									onClick={() => {
										setMode(v);
										setOpen(false);
									}}
								>
									<G name={icon} size={16} /> {label}
								</button>
							))}
						</div>
					</div>
				</>
			)}
		</div>
	);
}