/*
 * Temperatures are rounded once, after converting: 31 °F is -0.56 °C, and rounding
 * that first gave 30 °F. Loads the module with a stub of MagicMirror's Module.
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

global.config = { units: "metric" };
global.WPWeatherUtils = require("../weatherutils.js");
let definition;
global.Module = { register: (name, module) => { definition = module; } };
require("../MMM-WeatherDeluxe.js");

function filters (config) {
	const found = {};
	const module = Object.assign({}, definition, {
		config: Object.assign({}, definition.defaults, config),
		nunjucksEnvironment: () => ({ addFilter: (name, filter) => { found[name] = filter; } })
	});
	module.addFilters();
	return found;
}

test("every whole °F survives the trip through °C", () => {
	const f = filters({ tempUnits: "imperial", roundTemp: true });
	for (let temp = -40; temp <= 120; temp++) {
		assert.strictEqual(f.unit((temp - 32) / 1.8, "temperature"), `${temp}°`);
		assert.strictEqual(f.wdTemp((temp - 32) / 1.8, "first"), `${temp}°`);
	}
});

test("a missing temperature doesn't turn into 32 °F", () => {
	const f = filters({ tempUnits: "imperial", roundTemp: true });
	assert.strictEqual(f.unit(null, "temperature"), "NaN°");
});

test("no template rounds a temperature before converting it", () => {
	for (const file of ["current.njk", "forecast.njk", "hourly.njk"]) {
		const text = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
		assert.doesNotMatch(text, /roundValue \| (unit\("temperature"\)|wdTemp)/, file);
	}
});
