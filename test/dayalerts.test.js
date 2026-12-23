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

test("most serious first, then by start; each kind once; unknown severity last", () => {
	const a = [
		alert("Special Weather Statement", "Unknown", iso(24, 1), iso(24, 20)),
		alert("Coastal Flood Advisory", "Minor", iso(24, 8), iso(24, 12)),
		alert("Wind Advisory", "Moderate", iso(24, 9), iso(24, 18)),
		alert("Wind Advisory", "Moderate", iso(24, 19), iso(25, 3)),
		alert("Dense Fog Advisory", "Moderate", iso(24, 2), iso(24, 10)),
		alert("Winter Storm Warning", "Severe", iso(24, 13), iso(25, 7))
	];
	assert.deepStrictEqual(on(a, 24), ["Winter Storm Warning", "Dense Fog Advisory", "Wind Advisory", "Coastal Flood Advisory", "Special Weather Statement"]);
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
