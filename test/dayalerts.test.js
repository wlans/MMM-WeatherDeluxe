const test = require("node:test");
const assert = require("node:assert");
const A = require("../dayalerts.js");

const NOW = new Date(2026, 11, 22, 12).getTime();
const iso = (day, hour = 0) => new Date(2026, 11, day, hour).toISOString();
const on = (alerts, day) => A.forDay(alerts, new Date(2026, 11, day), new Date(2026, 11, day + 1), NOW).map((a) => a.event);
const alert = (event, severity, onset, ends, expires = null) => ({ event, severity, onset, ends, expires });

test("an alert is on every day it is in effect, and no other", () => {
	const a = [alert("Winter Storm Warning", "Severe", iso(24, 13), iso(25, 7))];
	assert.deepStrictEqual([23, 24, 25, 26].map((d) => on(a, d).length), [0, 1, 1, 0]);
});

test("an alert that ends at midnight is not on the next day", () => {
	assert.deepStrictEqual(on([alert("Wind Advisory", "Moderate", iso(24, 6), iso(25))], 25), []);
});

test("an alert already in effect is on today; one that is over is not", () => {
	assert.deepStrictEqual(on([alert("Flood Watch", "Severe", iso(20), iso(23, 6))], 22), ["Flood Watch"]);
	assert.deepStrictEqual(on([alert("Flood Watch", "Severe", iso(22, 1), iso(22, 9))], 22), []);
});

test("without an end, the expiry is used, or the start if it expires before that", () => {
	assert.deepStrictEqual(on([alert("Flood Warning", "Severe", iso(22), null, iso(23, 9))], 23), ["Flood Warning"]);
	const early = [alert("Flood Watch", "Severe", iso(24, 6), null, iso(23))];
	assert.deepStrictEqual([23, 24, 25].map((d) => on(early, d).length), [0, 1, 0]);
});

test("most serious first, then by start; unknown severity last", () => {
	const a = [
		alert("Special Weather Statement", "Unknown", iso(24, 1), iso(24, 20)),
		alert("Coastal Flood Advisory", "Minor", iso(24, 8), iso(24, 12)),
		alert("Wind Advisory", "Moderate", iso(24, 9), iso(24, 18)),
		alert("Wind Advisory", "Moderate", iso(24, 19), iso(25, 3)),
		alert("Dense Fog Advisory", "Moderate", iso(24, 2), iso(24, 10)),
		alert("Winter Storm Warning", "Severe", iso(24, 13), iso(25, 7))
	];
	assert.deepStrictEqual(on(a, 24), ["Winter Storm Warning", "Dense Fog Advisory", "Wind Advisory", "Wind Advisory", "Coastal Flood Advisory", "Special Weather Statement"]);
});

const times = (alerts, day, format = 12) => {
	const [start, end] = [new Date(2026, 11, day), new Date(2026, 11, day + 1)];
	return A.forDay(alerts, start, end, NOW).map((a) => A.timeText(a, start, end, format));
};

test("the times are for that day", () => {
	const flood = [alert("Flood Watch", "Severe", iso(23, 22), iso(25, 7))];
	assert.deepStrictEqual([23, 24, 25].map((d) => times(flood, d)[0]), ["from 10 pm", "all day", "until 7 am"]);
	assert.deepStrictEqual(times([alert("Wind Advisory", "Moderate", iso(24, 4), iso(24, 19))], 24), ["4 am–7 pm"]);
	assert.deepStrictEqual(times([alert("Wind Advisory", "Moderate", iso(24, 4), iso(24, 19))], 24, 24), ["04:00–19:00"]);
	assert.deepStrictEqual(times([alert("Wind Advisory", "Moderate", iso(24), iso(25))], 24), ["all day"]);
	assert.strictEqual(A.clock(new Date(2026, 11, 24, 0, 30).getTime(), 12), "12:30 am");
	assert.strictEqual(A.clock(new Date(2026, 11, 24, 12).getTime(), 12), "12 pm");
});

test("an unknown end is not shown as one", () => {
	const flood = [alert("Flood Warning", "Severe", iso(22, 15), null, iso(24, 9))];
	assert.deepStrictEqual([22, 23, 24].map((d) => times(flood, d)[0]), ["from 3 pm", "all day", ""]);
	assert.deepStrictEqual(times([alert("Flood Warning", "Severe", iso(24, 6), null, iso(23))], 24), ["from 6 am"]);
});

test("the same kind of alert is joined when it overlaps, and separate when it doesn't", () => {
	const joined = [alert("Wind Advisory", "Moderate", iso(24, 9), iso(24, 18)), alert("Wind Advisory", "Moderate", iso(24, 12), iso(24, 21))];
	assert.deepStrictEqual(times(joined, 24), ["9 am–9 pm"]);
	const apart = [alert("Wind Advisory", "Moderate", iso(24, 4), iso(24, 8)), alert("Wind Advisory", "Moderate", iso(24, 19), iso(25, 3))];
	assert.deepStrictEqual(times(apart, 24), ["4 am–8 am", "from 7 pm"]);
});

test("bad or missing data gives no alerts", () => {
	assert.deepStrictEqual(on(undefined, 24), []);
	assert.deepStrictEqual(on([alert("Wind Advisory", "Moderate", null, iso(25))], 24), []);
});

test("colors follow colorBy, and the text stays readable", () => {
	const a = { color: "#D2B48C", eventColor: "#D2B48C", severityColor: "#FFA500" };
	assert.strictEqual(A.color(a, null), "#D2B48C");
	assert.strictEqual(A.color(a, "severity"), "#FFA500");
	assert.strictEqual(A.color({ color: null }, null), "#cccccc");
	assert.strictEqual(A.textColor("#FFFF00"), "#000");
	assert.strictEqual(A.textColor("#0000FF"), "#fff");
});
