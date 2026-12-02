// @ts-nocheck
// Small helpers for drawing the analytics line chart.

// A round "nice" top value for the chart, so the axis ticks are clean numbers.
export function niceMax(v: number) {
	if (!(v > 0)) return 4;
	const raw = v / 4;
	const exp = Math.pow(10, Math.floor(Math.log10(raw)));
	const f = raw / exp;
	const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
	return Math.max(4, step * 4);
}

export function compact(n: number) {
	n = Number(n) || 0;
	if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
	if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
	return String(Math.round(n * 10) / 10);
}

// Smooth curve through the points without overshooting (monotone cubic).
export function smoothPath(pts: [number, number][]) {
	const n = pts.length;
	if (n === 0) return "";
	if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
	const dx: number[] = [];
	const m: number[] = [];
	for (let i = 0; i < n - 1; i++) {
		dx[i] = pts[i + 1][0] - pts[i][0] || 1;
		m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i];
	}
	const t: number[] = new Array(n);
	t[0] = m[0];
	t[n - 1] = m[n - 2];
	for (let i = 1; i < n - 1; i++) {
		if (m[i - 1] * m[i] <= 0) t[i] = 0;
		else {
			const w1 = 2 * dx[i] + dx[i - 1];
			const w2 = dx[i] + 2 * dx[i - 1];
			t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
		}
	}
	let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
	for (let i = 0; i < n - 1; i++) {
		const x0 = pts[i][0], y0 = pts[i][1], x1 = pts[i + 1][0], y1 = pts[i + 1][1];
		const h = dx[i] / 3;
		d += ` C${(x0 + h).toFixed(1)},${(y0 + t[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
	}
	return d;
}

export function areaPath(line: string, firstX: number, lastX: number, baseY: number) {
	return `${line} L${lastX.toFixed(1)},${baseY} L${firstX.toFixed(1)},${baseY} Z`;
}