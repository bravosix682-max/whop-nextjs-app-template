// @ts-nocheck
"use client";

import { useEffect, useId, useRef, useState } from "react";
import { areaPath, compact, niceMax, smoothPath } from "@/lib/chart-math";

const PT = 16;
const PB = 34;

export function AnalyticsChart({ labels, tabs }: any) {
	const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
	const [tab, setTab] = useState(tabs[0].key);
	const [hover, setHover] = useState<number | null>(null);
	const svg = useRef<SVGSVGElement>(null);
	const wrap = useRef<HTMLDivElement>(null);
	const [size, setSize] = useState({ w: 900, h: 300 });
	useEffect(() => {
		const el = wrap.current;
		if (!el) return;
		const measure = () => {
			const w = Math.max(260, Math.round(el.clientWidth || 900));
			setSize((o) => {
				const h = w < 560 ? 230 : 300;
				return o.w === w && o.h === h ? o : { w, h };
			});
		};
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		return () => ro.disconnect();
	}, []);
	const W = size.w;
	const H = size.h;
	const PL = W < 560 ? 38 : 48;
	const PR = W < 560 ? 12 : 18;
	const t = tabs.find((x: any) => x.key === tab) ?? tabs[0];
	const n = labels.length;
	const max = niceMax(Math.max(1, ...t.main, ...(t.second ?? [0])));
	const x = (i: number) => PL + (n <= 1 ? 0 : (i * (W - PL - PR)) / (n - 1));
	const y = (v: number) => PT + (H - PT - PB) * (1 - v / max);
	const main: [number, number][] = t.main.map((v: number, i: number) => [x(i), y(v)]);
	const second: [number, number][] = (t.second ?? []).map((v: number, i: number) => [x(i), y(v)]);
	const mainLine = smoothPath(main);
	const baseY = H - PB;
	const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(W / 95))));
	const ticks = [0, 1, 2, 3, 4].map((k) => (max * k) / 4);
	const total = t.main.reduce((a: number, b: number) => a + b, 0);

	function move(clientX: number) {
		const el = svg.current;
		if (!el || n === 0) return;
		const r = el.getBoundingClientRect();
		const rel = ((clientX - r.left) / r.width) * W;
		const i = Math.round(((rel - PL) / (W - PL - PR)) * (n - 1));
		setHover(Math.max(0, Math.min(n - 1, i)));
	}

	return (
		<div className="an-chart-card">
			<div className="an-tabs-row" role="tablist">
				{tabs.map((x2: any) => (
					<button key={x2.key} type="button" role="tab" aria-selected={x2.key === t.key} className={`an-tab${x2.key === t.key ? " on" : ""}`} onClick={() => { setTab(x2.key); setHover(null); }}>
						{x2.label}
					</button>
				))}
			</div>

			{total === 0 && (!t.second || t.second.every((v: number) => v === 0)) ? (
				<div className="an-chart-empty">No {t.label.toLowerCase()} data in this period yet.</div>
			) : null}

			<div className="an-chart-wrap" ref={wrap}>
				<svg
					ref={svg}
					viewBox={`0 0 ${W} ${H}`}
					className="an-chart-svg"
					role="img"
					aria-label={`${t.label} over time`}
					onMouseMove={(e) => move(e.clientX)}
					onMouseLeave={() => setHover(null)}
					onTouchMove={(e) => move(e.touches[0].clientX)}
					onTouchEnd={() => setHover(null)}
				>
					<defs>
						<linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#ff6a2b" stopOpacity="0.38" />
							<stop offset="100%" stopColor="#ff6a2b" stopOpacity="0.02" />
						</linearGradient>
					</defs>
					{ticks.map((v, k) => (
						<g key={k}>
							<line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} className="an-gridline" />
							<text x={PL - 10} y={y(v) + 4} textAnchor="end" className="an-axis-t">{compact(v)}</text>
						</g>
					))}
					{labels.map((l: string, i: number) =>
						i % every === 0 ? (
							<text key={i} x={x(i)} y={H - 10} textAnchor="middle" className="an-axis-t">{l}</text>
						) : null,
					)}
					{main.length > 1 && <path d={areaPath(mainLine, main[0][0], main[main.length - 1][0], baseY)} fill={`url(#g${uid})`} />}
					{main.length > 1 && <path d={mainLine} className="an-line-main" />}
					{second.length > 1 && <path d={smoothPath(second)} className="an-line-second" />}
					{n <= 31 && main.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={hover === i ? 5 : 2.6} className="an-dot-main" />)}
					{n <= 31 && second.map((p, i) => <circle key={`s${i}`} cx={p[0]} cy={p[1]} r={hover === i ? 4.5 : 2.4} className="an-dot-second" />)}
					{hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PT} y2={baseY} className="an-hover-line" />}
					<rect x={PL} y={0} width={W - PL - PR} height={H} fill="transparent" />
				</svg>
				{hover !== null && (
					<div className="an-tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(t.main[hover]) / H) * 100}%` }}>
						<span className="an-tip-date">{labels[hover]}</span>
						<b>
							{t.main[hover].toLocaleString("en-US")} {t.mainLabel.toLowerCase()}
						</b>
						{t.second ? (
							<span className="an-tip-2">
								{t.second[hover].toLocaleString("en-US")} {t.secondLabel.toLowerCase()}
							</span>
						) : null}
					</div>
				)}
			</div>

			<div className="an-legend2">
				<span><i style={{ background: "#ff6a2b" }} />{t.mainLabel}</span>
				{t.second ? <span><i style={{ background: "#4b8bff" }} />{t.secondLabel}</span> : null}
			</div>
		</div>
	);
}