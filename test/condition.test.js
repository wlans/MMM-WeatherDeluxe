const test = require("node:test");
const assert = require("node:assert");
const U = require("../weatherutils.js");

test("WMO codes give phosphor's names", () => {
	const expect = {
		0: "Clear", 1: "Partly cloudy", 2: "Partly cloudy", 3: "Cloudy", 45: "Fog", 48: "Fog",
		51: "Drizzle", 53: "Drizzle", 55: "Drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
		61: "Rain", 63: "Rain", 65: "Rain", 66: "Freezing rain", 67: "Freezing rain",
		71: "Snow", 73: "Snow", 75: "Snow", 77: "Snow", 80: "Showers", 81: "Showers", 82: "Showers",
		85: "Snow", 86: "Snow", 95: "Thunderstorm", 96: "Thunderstorm", 99: "Thunderstorm"
	};
	for (const [code, name] of Object.entries(expect)) assert.strictEqual(U.conditionName(Number(code), "na"), name, `code ${code}`);
});

test("the code wins over the icon", () => {
	// Open-Meteo shows heavy drizzle with the thunderstorm icon.
	assert.strictEqual(U.conditionName(55, "day-thunderstorm"), "Drizzle");
});

test("without a code, the icon type gives the name", () => {
	const expect = {
		"day-sunny": "Clear", "night-clear": "Clear", "day-cloudy": "Partly cloudy", "night-alt-cloudy": "Partly cloudy",
		cloudy: "Cloudy", "day-sunny-overcast": "Cloudy", "day-sprinkle": "Drizzle", rain: "Rain", "night-rain": "Rain",
		showers: "Showers", "day-showers": "Showers", thunderstorm: "Thunderstorm", "night-alt-lightning": "Thunderstorm",
		snow: "Snow", sleet: "Sleet", "day-hail": "Hail", "rain-mix": "Rain and snow", fog: "Fog", "day-haze": "Haze",
		"cloudy-windy": "Windy", sandstorm: "Dust"
	};
	for (const [type, name] of Object.entries(expect)) assert.strictEqual(U.conditionName(null, type), name, type);
	assert.strictEqual(U.conditionName(null, "na"), "");
	assert.strictEqual(U.conditionName(undefined, undefined), "");
});

test("the WMO code picks the animation, not the rough icon", () => {
	const cases = [
		[51, "day-sprinkle", "drizzle"], [53, "day-showers", "drizzle"], [55, "day-thunderstorm", "drizzle"],
		[56, "snowflake-cold", "drizzle"], [61, "day-sprinkle", "rain"], [65, "day-thunderstorm", "rain"],
		[80, "day-sprinkle", "rain"], [82, "day-thunderstorm", "rain"], [85, "day-rain-mix", "snow"],
		[73, "day-snow-wind", "snow"], [45, "day-fog", "fog"], [95, "day-thunderstorm", "storm"], [99, "day-sleet-storm", "storm"]
	];
	for (const [code, type, kind] of cases) assert.strictEqual(U.sceneKind(type, code), kind, `code ${code}`);
	// Clear to cloudy: the icon type still decides (day or night, sun or moon).
	assert.strictEqual(U.sceneKind("night-clear", 0), "night");
	assert.strictEqual(U.sceneKind("day-sunny", 0), null);
	assert.strictEqual(U.sceneKind("day-cloudy", 2), "partly");
	// Without a code, as before.
	assert.strictEqual(U.sceneKind("day-thunderstorm"), "storm");
	assert.strictEqual(U.sceneKind("day-sprinkle"), "drizzle");
	// Heavy drizzle draws drizzle drops and no lightning.
	const html = U.iconInner("day-thunderstorm", true, 1, 55);
	assert.match(html, /wd-drizzle/);
	assert.doesNotMatch(html, /wd-bolt/);
	assert.strictEqual(U.iconClasses("day-thunderstorm", true, 55), " wd-scene");
	assert.strictEqual(U.iconInner("day-thunderstorm", false, 1, 55), "");
});

test("bothUnits: the other units", () => {
	assert.strictEqual(U.otherTempUnits("imperial"), "metric");
	assert.strictEqual(U.otherTempUnits("metric"), "imperial");
	assert.strictEqual(U.otherPressureUnits("inHg"), "hPa");
	assert.strictEqual(U.otherPressureUnits("hPa"), "inHg");
	assert.strictEqual(U.otherPressureUnits("mmHg"), "inHg");
	assert.strictEqual(Math.round(U.convertTemp(15, "imperial")), 59);
	assert.strictEqual(U.pressureNumber(1007.2, "inHg"), "29.74");
});

test("bothUnits: the other wind units", () => {
	assert.strictEqual(U.otherWindUnits("imperial"), "kmh");
	assert.strictEqual(U.otherWindUnits("kmh"), "imperial");
	assert.strictEqual(U.otherWindUnits("metric"), "imperial");
	assert.strictEqual(U.otherWindUnits("beaufort"), null);
	assert.strictEqual(U.windUnitName("imperial"), "mph");
	assert.strictEqual(U.windUnitName("kmh"), "km/h");
	assert.strictEqual(U.windUnitName("metric"), "m/s");
	assert.strictEqual(Math.round(U.convertWind(6.26, "imperial")), 14);
	assert.strictEqual(Math.round(U.convertWind(6.26, "kmh")), 23);
});
