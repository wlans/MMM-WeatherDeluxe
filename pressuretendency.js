/* exported WPPressureTendency */

/*
 * Pressure tendency: how the sea-level pressure changed over the last few hours
 * (3 by default), following the WMO "characteristic of pressure tendency" (code
 * table 0200, as used in the 3-hour tendency group of US and international
 * weather reports) and the US "pressure rising/falling rapidly" rule (Federal
 * Meteorological Handbook No. 1: 0.06 inHg, 2.03 hPa, or more in an hour).
 *
 * WMO-inspired, not WMO-compliant: the WMO code is read from a station barograph;
 * here it comes from model values (15-minutely where Open-Meteo has them, hourly
 * otherwise). See the README.
 *
 * The calculation knows nothing about the display: analyze() returns numbers and
 * a code, and the module decides how to show them.
 *
 * How it works:
 *   1. Missing values, junk and duplicates are dropped; readings older than the
 *      window plus one reading interval are kept, so the start can be interpolated.
 *   2. The net change (the WMO "ppp") is the reading now minus the reading at the
 *      start of the window, interpolated where it falls between readings; where
 *      either is missing, the fitted curve stands in. As in the WMO table, the
 *      pressure is "the same" only when the change is under the data's 0.1 hPa
 *      resolution: there is no wider steady band for the code.
 *   3. A quadratic (least squares) is fitted through the readings. Its slope at
 *      the start and at the end of the window tell whether the pressure is
 *      speeding up or slowing down; a turning point inside the window with enough
 *      change on both sides is a reversal. Fitting a curve through every reading,
 *      rather than comparing two, keeps a single odd value from flipping it.
 *      The thresholds for those are smaller with 15-minute data, which shows
 *      changes more finely than hourly data.
 *   4. Too few readings for a curve (fewer than 3, or less than 60 % of the
 *      window covered): a straight line, which can only say rising, same or
 *      falling (codes 2, 4, 7). Fewer than 2 readings, or less than half the
 *      window: no result.
 *   5. Check: if the last hour of readings goes against the end of the curve
 *      (the pressure went down, up and down again), the curve can't describe
 *      it; it is reported by the net change only, as the WMO reports an
 *      unsteady trace (2 or 7).
 *   6. Rapid (US rule): the change over the last hour is 2.03 hPa or more.
 *
 * Codes (WMO 0200 wording in brackets):
 *   0 rising, then falling     [increasing, then decreasing; same or higher than 3 h ago]
 *   1 rising more slowly       [increasing, then steady; or increasing, then increasing more slowly]
 *   2 rising steadily          [increasing (steadily or unsteadily)]
 *   3 rising faster            [decreasing or steady, then increasing; or increasing, then increasing more rapidly]
 *   4 steady                   [steady; same as 3 h ago]
 *   5 falling, then rising     [decreasing, then increasing; same or lower than 3 h ago]
 *   6 falling more slowly      [decreasing, then steady; or decreasing, then decreasing more slowly]
 *   7 falling steadily         [decreasing (steadily or unsteadily)]
 *   8 falling faster           [steady or increasing, then decreasing; or decreasing, then decreasing more rapidly]
 *
 * As in the WMO table, codes 3 and 8 also hold the curves that turned round
 * (fell then rose but ended higher: 3; rose then fell but ended lower: 8), and
 * 1 and 6 the ones that levelled off. `shape` says which curve it was.
 *
 * The five-arrow trend (the simple display) keeps a steady band (`steady`) and a
 * fast band (`fast`): the standards have none for a display like that. A rapid
 * change by the US rule always shows as fast.
 */
const WPPressureTendency = {
	DEFAULTS: {
		hours: 3, // the window
		steady: 1, // hPa over the window: the five-arrow display calls a smaller change steady
		fast: 3, // hPa over the window: the five-arrow display calls this much or more fast
		same: 0.1, // hPa: a smaller net change is "the same" (the data's resolution, as in WMO reports)
		reversal: null, // hPa: a turn needs this much change on both sides; null = 0.3 (15-minute data) or 0.5 (hourly)
		accel: null, // hPa per hour: the rate must change this much to be faster or slower; null = 0.2 (15-minute) or 0.4 (hourly)
		flat: 0.1, // hPa per hour: a rate under this is steady ("rising, then steady")
		rapid: 2.03 // hPa in the last hour: rising or falling rapidly (US: 0.06 inHg per hour)
	},

	CODES: [
		{ code: 0, arrow: "↑↓", description: "Rising, then falling", wmo: "Increasing, then decreasing; the same or higher than at the start" },
		{ code: 1, arrow: "↑→", description: "Rising more slowly", wmo: "Increasing, then steady; or increasing, then increasing more slowly" },
		{ code: 2, arrow: "↑", description: "Rising steadily", wmo: "Increasing (steadily or unsteadily)" },
		{ code: 3, arrow: "⇈", description: "Rising faster", wmo: "Decreasing or steady, then increasing; or increasing, then increasing more rapidly" },
		{ code: 4, arrow: "→", description: "Steady", wmo: "Steady; the same as at the start" },
		{ code: 5, arrow: "↓↑", description: "Falling, then rising", wmo: "Decreasing, then increasing; the same or lower than at the start" },
		{ code: 6, arrow: "↓→", description: "Falling more slowly", wmo: "Decreasing, then steady; or decreasing, then decreasing more slowly" },
		{ code: 7, arrow: "↓", description: "Falling steadily", wmo: "Decreasing (steadily or unsteadily)" },
		{ code: 8, arrow: "⇊", description: "Falling faster", wmo: "Steady or increasing, then decreasing; or decreasing, then decreasing more rapidly" }
	],

	// The curve behind the code, in words. Several shapes share a code (see above).
	SHAPES: {
		"rise-fall": "Rising, then falling",
		"rise-slower": "Rising more slowly",
		"rise-then-steady": "Rising, then steady",
		rise: "Rising steadily",
		"rise-faster": "Rising faster",
		"steady-then-rise": "Steady, then rising",
		"fall-rise": "Falling, then rising",
		steady: "Steady",
		"fall-slower": "Falling more slowly",
		"fall-then-steady": "Falling, then steady",
		fall: "Falling steadily",
		"fall-faster": "Falling faster",
		"rise-unsteady": "Rising, unsteadily",
		"fall-unsteady": "Falling, unsteadily",
		"unsteady": "Unsteady, about the same",
		"steady-then-fall": "Steady, then falling"
	},

	// What the pattern can mean: cautious, and never rain or storms from pressure alone.
	INTERPRETATIONS: [
		"The rise has turned to a fall: a settled spell may be coming to an end.",
		"Still rising, but more slowly: conditions may be settling.",
		"A steady rise: often a sign of settled or improving weather.",
		"Rising faster: improvement may be on the way, sometimes with a brisk wind.",
		"Steady: little change is likely in the next few hours.",
		"The fall has turned to a rise: unsettled weather may be easing.",
		"Still falling, but more slowly: the change may be easing off.",
		"A steady fall: the weather may turn more unsettled.",
		"Falling faster: a change, often to windier or more unsettled weather, is more likely."
	],

	// Curves that don't fit one bend get their own note.
	SHAPE_INTERPRETATIONS: {
		"rise-unsteady": "Rising, but unevenly: the trend may not last.",
		"fall-unsteady": "Falling, but unevenly: the trend may not last.",
		unsteady: "Up and down, about the same overall: no clear trend."
	},

	/**
	 * The cautious note for a result: by its shape where that has one, else its code.
	 * @param {object} result from analyze()
	 * @returns {string} the note
	 */
	interpretation (result) {
		return WPPressureTendency.SHAPE_INTERPRETATIONS[result.shape] || WPPressureTendency.INTERPRETATIONS[result.code];
	},

	/**
	 * Classifies the pressure over the window ending now.
	 * @param {{t: number, p: number|null}[]} readings t in hours relative to now (0 = now, -3 = 3 hours ago), p in hPa; null or NaN p = missing
	 * @param {object} [options] see DEFAULTS
	 * @returns {object|null} { code, shape, trend, change, rateStart, rateEnd, method, readings } or null without enough readings
	 *   trend is the five-arrow trend: "rising-fast", "rising", "steady", "falling" or "falling-fast"
	 */
	analyze (readings, options = {}) {
		const o = Object.assign({}, WPPressureTendency.DEFAULTS, options);
		const H = o.hours;
		const all = WPPressureTendency.clean(readings, H);
		if (all.length < 2) return null;
		const step = WPPressureTendency.spacing(all);
		const dense = step <= 0.5;
		const reversal = o.reversal ?? (dense ? 0.3 : 0.5);
		const accel = o.accel ?? (dense ? 0.2 : 0.4);
		// Fit over the window plus one reading interval before it.
		const pts = all.filter((r) => r.t >= -H - Math.max(step, 0.25) - 1e-6);
		if (pts.length < 2) return null;
		const span = Math.min(0, pts[pts.length - 1].t) - Math.max(-H, pts[0].t);
		if (span < H / 2) return null;

		const observedAt = (t) => WPPressureTendency.interpolate(all, t, Math.max(1.5, 1.5 * step));
		let fit = null;
		if (pts.length >= 3 && span >= 0.6 * H) fit = WPPressureTendency.quadratic(pts);
		const model = fit || WPPressureTendency.linear(pts);
		if (!model) return null;
		const f = (t) => model.a + model.b * t + model.c * t * t;
		const slope = (t) => model.b + 2 * model.c * t;

		const start = observedAt(-H) ?? f(-H);
		const end = observedAt(0) ?? f(0);
		const change = end - start;
		const rateStart = slope(-H);
		const rateEnd = slope(0);
		const lastHour = end - (observedAt(-1) ?? f(-1));

		let code;
		let shape;
		let turned = false;
		let legB = null;
		if (fit && fit.c !== 0) {
			const tv = -fit.b / (2 * fit.c);
			if (tv > -H && tv < 0) {
				const legA = f(tv) - f(-H);
				legB = f(0) - f(tv);
				// The readings themselves must show the dip or peak too, not just the curve
				// (a flat line that then shoots up bends the curve down before it).
				const inside = pts.filter((r) => r.t >= -H - 1e-6).map((r) => r.p);
				const peak = legA > 0 ? Math.max(...inside) : Math.min(...inside);
				const real = Math.abs(peak - start) >= reversal / 2 && Math.abs(peak - end) >= reversal / 2;
				if (real && Math.sign(legA) !== Math.sign(legB) && Math.abs(legA) >= reversal && Math.abs(legB) >= reversal) {
					turned = true;
					shape = legA > 0 ? "rise-fall" : "fall-rise";
					if (legA > 0) code = change >= -o.same ? 0 : 8;
					else code = change <= o.same ? 5 : 3;
				}
			}
		}
		if (!turned) {
			if (Math.abs(change) < o.same) {
				code = 4;
				shape = "steady";
			} else {
				const up = change > 0;
				// Rates in the direction of the change: positive = moving that way.
				const s0 = up ? rateStart : -rateStart;
				const s1 = up ? rateEnd : -rateEnd;
				const faster = fit && s1 - s0 >= accel && s1 >= 1.5 * s0;
				const slower = fit && s0 - s1 >= accel && s1 <= s0 / 1.5;
				if (faster) {
					code = up ? 3 : 8;
					shape = (s0 < o.flat ? "steady-then-" : "") + (up ? "rise" : "fall") + (s0 < o.flat ? "" : "-faster");
				} else if (slower) {
					code = up ? 1 : 6;
					shape = (up ? "rise" : "fall") + (s1 < o.flat ? "-then-steady" : "-slower");
				} else {
					code = up ? 2 : 7;
					shape = up ? "rise" : "fall";
				}
			}
		}
		/*
		 * A curve bends only once. If the readings of the last hour go the other way
		 * from the curve's end (it went down, up and down again, say), the shape is
		 * more complicated than the curve: report it as the WMO does an unsteady
		 * trace, by the net change only (2 or 7, "steadily or unsteadily").
		 */
		const lastObserved = observedAt(0) !== null && observedAt(-1) !== null;
		if (fit && lastObserved && Math.abs(lastHour) >= Math.max(0.2, o.same * 2) && Math.sign(lastHour) !== Math.sign(rateEnd)
			&& Math.abs(rateEnd) >= o.flat / 2) {
			turned = false;
			legB = null;
			if (Math.abs(change) < o.same) {
				code = 4;
				shape = "unsteady";
			} else {
				code = change > 0 ? 2 : 7;
				shape = change > 0 ? "rise-unsteady" : "fall-unsteady";
			}
		}
		const rapid = Math.abs(lastHour) >= o.rapid ? (lastHour > 0 ? "rising" : "falling") : null;
		return {
			code,
			shape,
			trend: WPPressureTendency.fiveArrow(code, change, turned ? legB : null, rapid, o),
			change,
			lastHour,
			rapid,
			rateStart,
			rateEnd,
			method: fit ? "quadratic" : "linear",
			interval: Math.round(step * 60), // minutes between readings
			readings: pts.length
		};
	},

	/**
	 * The five-arrow trend: the net change in bands (steady / rising / fast). A
	 * rapid change by the US rule is always fast. A curve that turned round and
	 * came back near where it started shows the way it is going now, if that last
	 * leg is at least half the steady band.
	 * @param {number} code 0-8
	 * @param {number} change hPa over the window
	 * @param {number|null} legB hPa since the turn, when it turned round
	 * @param {string|null} rapid "rising", "falling" or null
	 * @param {object} o options
	 * @returns {string} rising-fast, rising, steady, falling or falling-fast
	 */
	fiveArrow (code, change, legB, rapid, o) {
		if (rapid) return `${rapid}-fast`;
		if ((code === 0 || code === 5) && legB !== null && Math.abs(legB) >= o.steady / 2) return legB > 0 ? "rising" : "falling";
		if (change >= o.fast) return "rising-fast";
		if (change >= o.steady) return "rising";
		if (change <= -o.fast) return "falling-fast";
		if (change <= -o.steady) return "falling";
		return "steady";
	},

	/** Readings in [-hours - 1, 0], numeric, sorted by time, one per time. */
	clean (readings, hours) {
		const pts = (readings || [])
			.filter((r) => r && typeof r.t === "number" && typeof r.p === "number" && isFinite(r.t) && isFinite(r.p) && r.p > 800 && r.p < 1100)
			.filter((r) => r.t >= -hours - 1 && r.t <= 0.01)
			.map((r) => ({ t: Math.min(r.t, 0), p: r.p }))
			.sort((a, b) => a.t - b.t);
		return pts.filter((r, i) => i === 0 || Math.abs(r.t - pts[i - 1].t) > 1e-6);
	},

	/** The usual time between readings, in hours (the median gap). */
	spacing (pts) {
		const gaps = [];
		for (let i = 1; i < pts.length; i++) gaps.push(pts[i].t - pts[i - 1].t);
		if (!gaps.length) return 1;
		gaps.sort((a, b) => a - b);
		return gaps[Math.floor(gaps.length / 2)];
	},

	/** The reading at t, interpolated between the readings either side (at most maxGap hours apart); null if none. */
	interpolate (pts, t, maxGap = 1.5) {
		for (let i = 0; i < pts.length; i++) {
			if (Math.abs(pts[i].t - t) < 1e-6) return pts[i].p;
		}
		for (let i = 0; i < pts.length - 1; i++) {
			const a = pts[i];
			const b = pts[i + 1];
			if (a.t < t && t < b.t && b.t - a.t <= maxGap) return a.p + (b.p - a.p) * (t - a.t) / (b.t - a.t);
		}
		return null;
	},

	/** Least squares p = a + b t + c t^2; null if the readings can't fix a curve. */
	quadratic (pts) {
		const n = pts.length;
		const m = pts.reduce((s, r) => s + r.t, 0) / n; // centre t for a well-conditioned fit
		let s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
		for (const r of pts) {
			const x = r.t - m;
			s1 += x; s2 += x * x; s3 += x * x * x; s4 += x * x * x * x;
			y0 += r.p; y1 += x * r.p; y2 += x * x * r.p;
		}
		const sol = WPPressureTendency.solve3([[n, s1, s2], [s1, s2, s3], [s2, s3, s4]], [y0, y1, y2]);
		if (!sol) return null;
		const [A, B, C] = sol; // in x = t - m
		return { a: A - B * m + C * m * m, b: B - 2 * C * m, c: C };
	},

	/** Least squares straight line, as a quadratic with c = 0. */
	linear (pts) {
		const n = pts.length;
		const mt = pts.reduce((s, r) => s + r.t, 0) / n;
		const mp = pts.reduce((s, r) => s + r.p, 0) / n;
		let sxy = 0, sxx = 0;
		for (const r of pts) {
			sxy += (r.t - mt) * (r.p - mp);
			sxx += (r.t - mt) * (r.t - mt);
		}
		if (sxx === 0) return null;
		const b = sxy / sxx;
		return { a: mp - b * mt, b, c: 0 };
	},

	/** Solves a 3x3 system by Gaussian elimination with pivoting; null if singular. */
	solve3 (M, v) {
		const A = M.map((row, i) => [...row, v[i]]);
		for (let col = 0; col < 3; col++) {
			let piv = col;
			for (let r = col + 1; r < 3; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
			if (Math.abs(A[piv][col]) < 1e-9) return null;
			[A[col], A[piv]] = [A[piv], A[col]];
			for (let r = 0; r < 3; r++) {
				if (r === col) continue;
				const k = A[r][col] / A[col][col];
				for (let c = col; c < 4; c++) A[r][c] -= k * A[col][c];
			}
		}
		return [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]];
	},

	/**
	 * A small inline SVG of the readings over the window (no chart library): a line
	 * through the readings (with a dot at each when they are hourly), a brighter dot for now, and
	 * a faint dashed line at the starting value so the net change shows. White on
	 * black like the rest of MagicMirror; its size comes from CSS (em), so it scales.
	 * @param {{t: number, p: number}[]} readings t in hours relative to now
	 * @param {number} hours the window
	 * @returns {string} the SVG, or "" with fewer than 2 readings
	 */
	chartSvg (readings, hours = 3) {
		const pts = WPPressureTendency.clean(readings, hours).filter((r) => r.t >= -hours - 1e-6);
		const start = WPPressureTendency.interpolate(WPPressureTendency.clean(readings, hours), -hours);
		if (start !== null && (!pts.length || pts[0].t > -hours + 1e-6)) pts.unshift({ t: -hours, p: start });
		if (pts.length < 2) return "";
		const W = 100, Hh = 30, pad = 3;
		const lo = Math.min(...pts.map((r) => r.p));
		const hi = Math.max(...pts.map((r) => r.p));
		const range = Math.max(hi - lo, 2); // at least 2 hPa tall, so a steady line looks flat
		const mid = (hi + lo) / 2;
		const x = (t) => (pad + (t + hours) / hours * (W - 2 * pad)).toFixed(1);
		const y = (p) => (Hh / 2 - (p - mid) / range * (Hh - 2 * pad)).toFixed(1);
		const line = pts.map((r) => `${x(r.t)},${y(r.p)}`).join(" ");
		// A dot at each reading when they are hourly; 15-minute data is drawn as a line only.
		const dots = WPPressureTendency.spacing(pts) < 0.5 ? "" : pts.slice(0, -1).map((r) => `<circle cx="${x(r.t)}" cy="${y(r.p)}" r="1.4" class="pt-dot"/>`).join("");
		const last = pts[pts.length - 1];
		const base = `<line x1="${pad}" x2="${W - pad}" y1="${y(pts[0].p)}" y2="${y(pts[0].p)}" class="pt-base"/>`;
		return `<svg class="pressure-chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Pressure over the last ${hours} hours">`
			+ `${base}<polyline points="${line}" class="pt-line"/>${dots}`
			+ `<circle cx="${x(last.t)}" cy="${y(last.p)}" r="2.2" class="pt-now"/></svg>`;
	}
};

if (typeof module !== "undefined") module.exports = WPPressureTendency;
