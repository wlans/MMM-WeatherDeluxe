/*
 * Tests for pressuretendency.js: every one of the nine patterns (and the extra
 * curve shapes the WMO table puts in codes 1, 3, 6 and 8), noise, reversals and
 * missing readings. Run with: node --test test/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../pressuretendency.js");

/*
 * Readings the way Open-Meteo gives them: hourly values on the hour from 4 hours
 * before this hour, plus the current reading now, `minutes` past the hour.
 */
function series (fn, { minutes = 20, noise = 0, rand = Math.random, drop = [] } = {}) {
	const m = minutes / 60;
	const out = [];
	for (let k = 4; k >= 0; k--) {
		const t = -k - m;
		out.push({ t, p: drop.includes(k) ? null : fn(t) + gauss(rand) * noise });
	}
	if (!drop.includes("now")) out.push({ t: 0, p: fn(0) + gauss(rand) * noise });
	return out;
}

// Open-Meteo's 15-minute values: every quarter hour from 3¼ hours ago to now.
function series15 (fn, { noise = 0, rand = Math.random, drop = [] } = {}) {
	const out = [];
	for (let k = 13; k >= 0; k--) {
		const t = -k / 4;
		out.push({ t, p: drop.includes(k) ? null : fn(t) + gauss(rand) * noise });
	}
	return out;
}

function gauss (rand) {
	const u = 1 - rand();
	const v = rand();
	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// A seeded random, so noisy runs are repeatable.
function seeded (seed) {
	let s = seed >>> 0;
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0;
		return s / 4294967296;
	};
}

// Curves over t in hours (0 = now, -3 = 3 hours ago).
const P0 = 1013;
const linear = (rate) => (t) => P0 + rate * t;
// Rate changing evenly from r0 (3 h ago) to r1 (now).
const ramp = (r0, r1) => (t) => P0 + r1 * t + (r1 - r0) / 6 * t * t;
// Peaks (or bottoms) at tp: rises by `up`, then changes by `down` to now.
const turn = (tp, up, down) => (t) => {
	// A smooth parabola through (-3, P0 - up), (tp, P0), (0, P0 + down)... fitted below.
	const pts = [[-3, -up], [tp, 0], [0, down]];
	// Lagrange interpolation through the three points.
	let v = 0;
	for (let i = 0; i < 3; i++) {
		let l = 1;
		for (let j = 0; j < 3; j++) if (j !== i) l *= (t - pts[j][0]) / (pts[i][0] - pts[j][0]);
		v += pts[i][1] * l;
	}
	return P0 + v;
};

const CASES = [
	// code, shape, curve, description
	[0, "rise-fall", turn(-1.5, 2, -1.2), "rose 2, fell 1.2: higher than 3 h ago"],
	[0, "rise-fall", turn(-1.5, 1.5, -1.5), "rose 1.5, fell 1.5: the same as 3 h ago"],
	[1, "rise-slower", ramp(1.2, 0.4), "rising 1.2 → 0.4 hPa/h"],
	[1, "rise-then-steady", ramp(1.3, 0.05), "rising, then levelling off"],
	[2, "rise", linear(0.7), "rising 0.7 hPa/h"],
	[3, "rise-faster", ramp(0.4, 1.3), "rising 0.4 → 1.3 hPa/h"],
	[3, "steady-then-rise", ramp(0.0, 1.2), "steady, then rising"],
	[3, "fall-rise", turn(-2, -0.8, 2), "fell 0.8, then rose 2: higher than 3 h ago"],
	[4, "steady", linear(0.02), "flat (0.06 hPa in 3 h, under the 0.1 resolution)"],
	[4, "steady", (t) => P0 + 0.15 * Math.sin(t * 2), "flat with a ripple"],
	[5, "fall-rise", turn(-1.5, -2, 1.2), "fell 2, rose 1.2: lower than 3 h ago"],
	[5, "fall-rise", turn(-1.5, -1.5, 1.5), "fell 1.5, rose 1.5: the same"],
	[6, "fall-slower", ramp(-1.2, -0.4), "falling 1.2 → 0.4 hPa/h"],
	[6, "fall-then-steady", ramp(-1.3, -0.05), "falling, then levelling off"],
	[7, "fall", linear(-0.7), "falling 0.7 hPa/h"],
	[8, "fall-faster", ramp(-0.4, -1.3), "falling 0.4 → 1.3 hPa/h"],
	[8, "steady-then-fall", ramp(0.0, -1.2), "steady, then falling"],
	[8, "rise-fall", turn(-2, 0.8, -2), "rose 0.8, then fell 2: lower than 3 h ago"]
];

test("all nine patterns and their extra WMO shapes, clean data", () => {
	for (const [code, shape, fn, what] of CASES) {
		for (const minutes of [0, 15, 30, 45, 59]) {
			const r = T.analyze(series(fn, { minutes }));
			assert.ok(r, `${what} @${minutes}: no result`);
			assert.equal(r.code, code, `${what} @${minutes}: code ${r.code} (${r.shape}), wanted ${code}`);
			assert.equal(r.shape, shape, `${what} @${minutes}: shape ${r.shape}, wanted ${shape}`);
			assert.equal(r.method, "quadratic");
		}
	}
	const seen = new Set(CASES.map((c) => c[0]));
	assert.equal(seen.size, 9);
});

/*
 * With noise a flat line wobbles by more than the 0.1 hPa "same" band, and a WMO
 * report would then say rising (2) or falling (7) too: for flat lines, accept those.
 */
const ok = (wanted, got) => got === wanted || (wanted === 4 && (got === 2 || got === 7));

test("noisy data (±0.1 hPa, the rounding of Open-Meteo values) keeps the pattern", () => {
	const rand = seeded(42);
	for (const [code, , fn, what] of CASES) {
		let right = 0;
		const runs = 200;
		for (let i = 0; i < runs; i++) {
			const r = T.analyze(series(fn, { minutes: Math.floor(rand() * 60), noise: 0.1, rand }));
			if (r && ok(code, r.code)) right++;
		}
		assert.ok(right / runs >= 0.85, `${what}: right ${right}/${runs}`);
	}
});

test("noise alone on a flat line: steady arrow, no reversal", () => {
	const rand = seeded(7);
	let steady = 0;
	let turned = 0;
	for (let i = 0; i < 500; i++) {
		const r = T.analyze(series(() => P0, { noise: 0.15, rand }));
		if (r.trend === "steady") steady++;
		if (r.code === 0 || r.code === 5) turned++;
	}
	assert.ok(steady >= 495, `steady ${steady}/500`);
	assert.ok(turned <= 15, `turned ${turned}/500`);
});

test("WMO: the code has no steady band, only the 0.1 hPa resolution", () => {
	// +0.3 hPa in 3 h: code 2 (rising), as a WMO report would give it; the five arrows still say steady.
	const r = T.analyze(series(linear(0.1)));
	assert.equal(r.code, 2);
	assert.equal(r.trend, "steady");
	assert.equal(T.analyze(series(linear(-0.1))).code, 7);
	assert.equal(T.analyze(series(linear(0.02))).code, 4);
});

test("one odd reading doesn't flip a clear trend", () => {
	const fn = linear(-0.7);
	const pts = series(fn, { minutes: 30 });
	pts[3].p += 0.6; // a spike in the middle
	const r = T.analyze(pts);
	assert.equal(r.trend, "falling");
	assert.ok([6, 7, 8].includes(r.code), `code ${r.code}`);
});

test("reversals: the five-arrow trend shows the way it is going now", () => {
	assert.equal(T.analyze(series(turn(-1.5, 2.5, -1)))?.trend, "falling"); // code 0
	assert.equal(T.analyze(series(turn(-1.5, -2.5, 1)))?.trend, "rising"); // code 5
	assert.equal(T.analyze(series(turn(-2, 0.8, -2)))?.trend, "falling"); // code 8
	assert.equal(T.analyze(series(turn(-2, -0.8, 2)))?.trend, "rising"); // code 3
	// A tiny wobble is not a reversal, and the arrow stays steady.
	const wobble = T.analyze(series(turn(-1.5, 0.3, -0.2)));
	assert.ok(![0, 5].includes(wobble.code), `code ${wobble.code}`);
	assert.equal(wobble.trend, "steady");
});

test("five-arrow bands match the old ones when nothing turned round", () => {
	const r = (rate) => T.analyze(series(linear(rate))).trend;
	assert.equal(r(1.2), "rising-fast"); // +3.6 in 3 h
	assert.equal(r(0.5), "rising"); // +1.5
	assert.equal(r(0.2), "steady"); // +0.6
	assert.equal(r(-0.5), "falling");
	assert.equal(r(-1.2), "falling-fast");
	// Custom thresholds.
	assert.equal(T.analyze(series(linear(0.5)), { steady: 2, fast: 4 }).trend, "steady");
});

test("missing readings", () => {
	const fn = ramp(0.4, 1.3);
	// One hourly value missing: still a curve, still the same code.
	for (const k of [1, 2, 3]) {
		const r = T.analyze(series(fn, { drop: [k] }));
		assert.equal(r.method, "quadratic", `drop ${k}`);
		assert.equal(r.code, 3, `drop ${k}`);
	}
	// The current reading missing: the last hourly value stands in, slope from the curve.
	assert.equal(T.analyze(series(fn, { drop: ["now"] })).code, 3);
	// The start missing: the curve gives the value 3 h ago.
	const noStart = T.analyze(series(linear(0.8), { minutes: 0, drop: [3, 4] }));
	assert.ok(noStart && Math.abs(noStart.change - 2.4) < 0.05, `change ${noStart?.change}`);
	// Only two readings: a straight line, rising/steady/falling only.
	const two = T.analyze([{ t: -2, p: 1010 }, { t: 0, p: 1012 }]);
	assert.equal(two.method, "linear");
	assert.equal(two.code, 2);
	assert.ok(Math.abs(two.change - 3) < 1e-9);
	// Too little: one reading, or two less than half the window apart.
	assert.equal(T.analyze([{ t: 0, p: 1012 }]), null);
	assert.equal(T.analyze([{ t: -1, p: 1011 }, { t: 0, p: 1012 }]), null);
	assert.equal(T.analyze([]), null);
	assert.equal(T.analyze(null), null);
	// Junk values are ignored.
	const junk = series(linear(-0.7)).concat([{ t: -1.5, p: NaN }, { t: -1.2, p: 0 }, { t: "x", p: 1000 }]);
	assert.equal(T.analyze(junk).code, 7);
});

test("other windows (pressureTrendHours)", () => {
	const pts = [];
	for (let t = -7; t <= 0; t++) pts.push({ t, p: 1010 - 0.5 * t });
	const r = T.analyze(pts, { hours: 6 });
	assert.equal(r.code, 7);
	assert.ok(Math.abs(r.change + 3) < 1e-9);
});

test("chart SVG", () => {
	const svg = T.chartSvg(series(ramp(0.4, 1.3), { minutes: 20 }), 3);
	assert.match(svg, /^<svg class="pressure-chart"/);
	assert.match(svg, /<polyline points="3\.0,/); // starts at the left edge (3 h ago, interpolated)
	assert.equal((svg.match(/class="pt-dot"/g) || []).length, 4); // 3 h ago, then the three hourly values inside the window
	assert.equal((svg.match(/class="pt-now"/g) || []).length, 1);
	assert.equal(T.chartSvg([{ t: 0, p: 1010 }]), "");
	// Flat data stays in the middle (at least 2 hPa tall).
	const flat = T.chartSvg([{ t: -3, p: 1010 }, { t: -2, p: 1010 }, { t: 0, p: 1010 }]);
	assert.match(flat, /cy="15\.0"/);
});

test("15-minute data: every pattern, clean", () => {
	for (const [code, shape, fn, what] of CASES) {
		const r = T.analyze(series15(fn));
		assert.equal(r.interval, 15);
		assert.equal(r.code, code, `${what}: code ${r.code} (${r.shape}), wanted ${code}`);
		assert.equal(r.shape, shape, `${what}: shape ${r.shape}, wanted ${shape}`);
	}
});

test("15-minute data: noise (±0.05 hPa) keeps the pattern", () => {
	const rand = seeded(99);
	for (const [code, , fn, what] of CASES) {
		let right = 0;
		for (let i = 0; i < 200; i++) if (ok(code, T.analyze(series15(fn, { noise: 0.05, rand })).code)) right++;
		assert.ok(right >= 180, `${what}: right ${right}/200`);
	}
});

test("15-minute data sees smaller turns than hourly", () => {
	// Rose 0.4, then fell 0.4: a turn with 15-minute data (0.3 each side is enough), not with hourly (0.5).
	const fn = turn(-1.5, 0.4, -0.4);
	assert.equal(T.analyze(series15(fn)).code, 0);
	assert.notEqual(T.analyze(series(fn)).code, 0);
});

test("15-minute data: missing readings", () => {
	const fn = ramp(-0.4, -1.3);
	assert.equal(T.analyze(series15(fn, { drop: [1, 2, 5, 9] })).code, 8);
	assert.equal(T.analyze(series15(fn, { drop: [0] })).code, 8); // no reading now: the curve stands in
	assert.equal(T.analyze(series15(fn, { drop: [12] })).code, 8); // none exactly 3 h ago
	const r = T.analyze(series15(fn, { drop: [0, 1, 2, 3, 4, 5, 6, 7, 8] })); // only 3¼ to 2¼ h ago
	assert.equal(r, null);
});

test("US rule: rising or falling rapidly is 2.03 hPa or more in the last hour", () => {
	// A squall: steady, then up 2.4 hPa in the last hour.
	const squall = (t) => P0 + (t > -1 ? 2.4 * (t + 1) : 0);
	const r = T.analyze(series15(squall));
	assert.equal(r.rapid, "rising");
	assert.equal(r.trend, "rising-fast"); // even though the 3-hour change is under fast (3)
	assert.equal(r.code, 3);
	assert.equal(r.shape, "steady-then-rise"); // not "falling, then rising": the readings never dipped
	assert.ok(Math.abs(r.lastHour - 2.4) < 1e-9);
	assert.equal(T.analyze(series15(linear(-2.1))).rapid, "falling");
	// 1.9 hPa an hour is not rapid.
	assert.equal(T.analyze(series15(linear(1.9))).rapid, null);
	assert.equal(T.analyze(series15(linear(1.9))).trend, "rising-fast"); // 5.7 in 3 h: fast by the band
});

test("down, up, down again (real New York data, 7 Dec 2026): unsteady, not a reversal", () => {
	const values = [1000.2, 999.9, 999.5, 999.3, 999.2, 999.3, 999.5, 999.8, 999.9, 999.9, 999.8, 999.7, 999.6];
	const pts = values.map((p, i) => ({ t: (i - 12) / 4, p }));
	const r = T.analyze(pts);
	assert.equal(r.code, 7);
	assert.equal(r.shape, "fall-unsteady");
	assert.equal(r.trend, "steady"); // −0.6 hPa in 3 h
	assert.ok(r.lastHour < 0);
});
