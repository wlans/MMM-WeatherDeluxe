const WPWeatherUtils = {

	/**
	 * Which animated sky scene animateIcons draws for a weather type, after the
	 * weather page of phosphor: clouds drift through and out of view in layers,
	 * rain and snow fall from a cloud deck, storms flash, fog bands slide,
	 * a clear night twinkles. null: keep the plain icon (the sun turns on its own).
	 * When the provider gives a WMO weather code (Open-Meteo), the code picks the
	 * scene for fog, drizzle, rain, snow and storms: the icon types it maps to are
	 * rough (heavy drizzle gets the thunderstorm icon, light rain the sprinkle).
	 * @param {string} type weather type, as in wi-<type>
	 * @param {number|null} code WMO weather code, if known
	 * @returns {string|null} storm, snow, rain, drizzle, fog, wind, cloudy, partly, night or null
	 */
	sceneKind (type, code = null) {
		if (typeof code === "number" && !isNaN(code)) {
			if (code === 45 || code === 48) return "fog";
			if (code >= 51 && code <= 57) return "drizzle";
			if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
			if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
			if (code >= 95) return "storm";
			// 0-3: clear to cloudy, which the icon type tells well enough (with day or night)
		}
		const t = type || "";
		if (/sandstorm/.test(t)) return "fog";
		if (/thunder|storm|lightning/.test(t)) return "storm";
		if (/snow/.test(t)) return "snow";
		if (/sprinkle/.test(t)) return "drizzle";
		if (/rain|shower|sleet|hail/.test(t)) return "rain";
		if (/fog|haze|dust|smoke/.test(t)) return "fog";
		if (t === "night-clear") return "night";
		if (t === "windy" || t === "strong-wind") return "wind";
		if (/cloud|overcast/.test(t)) return /^(day|night)-/.test(t) ? "partly" : "cloudy";
		return null;
	},

	/**
	 * Inner markup of a sky scene.
	 * @param {string} type weather type, as in wi-<type>
	 * @param {number} speed cloudSpeed: 1 is the default pace
	 * @param {number|null} code WMO weather code, if known
	 * @returns {string} HTML, empty when the type has no scene
	 */
	scene (type, speed = 1, code = null) {
		const kind = WPWeatherUtils.sceneKind(type, code);
		if (!kind) return "";
		const day = !/^night-/.test(type);
		const cloud = (layer, next) => `<span class="wd-cloud wd-${layer}${next ? " wd-next" : ""}"></span>`;
		const row = (layer) => cloud(layer, false) + cloud(layer, true);
		const many = (n, cls) => Array.from({ length: n }, (_, i) => `<span class="${cls} ${cls}-${i + 1}"></span>`).join("");
		const deck = row("far") + row("near");
		let inner = "";
		switch (kind) {
			case "night":
				inner = many(6, "wd-star") + "<span class=\"wd-shoot\"></span><span class=\"wi wi-night-clear wd-body wd-moon\"></span>";
				break;
			case "partly":
				inner = (day ? "<span class=\"wi wi-day-sunny wd-body wd-sun\"></span>" : many(4, "wd-star") + "<span class=\"wi wi-night-clear wd-body wd-moon\"></span>") + row("near");
				break;
			case "cloudy":
				inner = row("far") + row("mid") + row("near");
				break;
			case "fog": {
				// a dim sun or moon showing through, a faint haze and soft drifting mist
				const dim = /^day-/.test(type) ? "<span class=\"wi wi-day-sunny wd-body wd-veiled\"></span>"
					: /^night-/.test(type) ? "<span class=\"wi wi-night-clear wd-body wd-veiled\"></span>" : "";
				inner = dim + "<span class=\"wd-haze\"></span>" + many(6, "wd-band");
				break;
			}
			case "wind":
				inner = many(5, "wd-gust");
				break;
			case "drizzle":
				inner = many(5, "wd-drop") + deck;
				break;
			case "rain":
				inner = many(9, "wd-drop") + deck;
				break;
			case "snow":
				inner = many(8, "wd-flake") + deck;
				break;
			case "storm":
				// every cloud, far or near, carries a bolt that travels with it
				inner = many(9, "wd-drop") + deck.replace(/<span class="wd-cloud([^"]*)"><\/span>/g, "<span class=\"wd-cloud$1\"><span class=\"wd-bolt\"></span></span>");
				break;
		}
		const windy = /wind/.test(type) ? " wd-windy" : "";
		const pace = Number(speed) > 0 && Number(speed) !== 1 ? ` style="--wd-speed: ${Number(speed)}"` : "";
		return `<span class="wd-sky wd-${kind}${windy}"${pace}>${inner}</span>`;
	},

	/**
	 * Classes for a weather icon span.
	 * @param {string} type weather type, as in wi-<type>
	 * @param {boolean} animate whether this icon is animated
	 * @param {number|null} code WMO weather code, if known
	 * @returns {string} classes to add, with a leading space
	 */
	iconClasses (type, animate, code = null) {
		if (animate && WPWeatherUtils.sceneKind(type, code)) return " wd-scene";
		return ` wi-${type}${animate ? " wd-animate" : ""}`;
	},

	/**
	 * Inner markup for a weather icon span: the sky scene, or nothing.
	 * @param {string} type weather type, as in wi-<type>
	 * @param {boolean} animate whether this icon is animated
	 * @param {number} speed cloudSpeed: 1 is the default pace
	 * @param {number|null} code WMO weather code, if known
	 * @returns {string} HTML
	 */
	iconInner (type, animate, speed = 1, code = null) {
		return animate ? WPWeatherUtils.scene(type, speed, code) : "";
	},

	/**
	 * Value of a series at a time, interpolated between the two nearest points.
	 * @param {number[]} times unix seconds, ascending
	 * @param {number[]} values the series
	 * @param {number} at unix seconds
	 * @returns {number|null} the value, or null when the time is outside the series
	 */
	valueAt (times, values, at) {
		if (!Array.isArray(times) || !Array.isArray(values) || isNaN(at)) return null;
		for (let i = 0; i < times.length - 1; i++) {
			if (at >= times[i] && at <= times[i + 1]) {
				const a = values[i], b = values[i + 1];
				if (typeof a !== "number" || typeof b !== "number") return null;
				return a + (b - a) * (at - times[i]) / (times[i + 1] - times[i]);
			}
		}
		return null;
	},

	/**
	 * Trend from a pressure change in hPa.
	 * @param {number|null} change hPa over the trend period
	 * @param {number} steady below this, either way, it is steady
	 * @param {number} fast at or above this it is rising or falling fast
	 * @returns {string|null} rising-fast, rising, steady, falling, falling-fast, or null
	 */
	pressureTrend (change, steady = 1, fast = 3) {
		if (typeof change !== "number" || isNaN(change)) return null;
		if (change >= fast) return "rising-fast";
		if (change >= steady) return "rising";
		if (change <= -fast) return "falling-fast";
		if (change <= -steady) return "falling";
		return "steady";
	},

	/**
	 * Pressure in hPa to the given units.
	 * @param {number} hPa pressure
	 * @param {string} units "hPa", "inHg" or "mmHg"
	 * @returns {string} the value with its unit
	 */
	convertPressure (hPa, units) {
		return `${WPWeatherUtils.pressureNumber(hPa, units)} ${WPWeatherUtils.pressureUnitName(units)}`;
	},

	/**
	 * Pressure in hPa to the given units, the number only.
	 * @param {number} hPa pressure
	 * @param {string} units "hPa", "inHg" or "mmHg"
	 * @returns {string} the number
	 */
	pressureNumber (hPa, units) {
		switch (units) {
			case "inHg":
				return (hPa * 0.0295299830714).toFixed(2);
			case "mmHg":
				return String(Math.round(hPa * 0.750061683));
			default:
				return String(Math.round(hPa));
		}
	},

	/**
	 * The weather in a word or two, like phosphor's: "Clear", "Partly cloudy",
	 * "Drizzle", "Rain", "Showers", "Snow", "Thunderstorm"... From the WMO weather
	 * code when the provider gives one (Open-Meteo), otherwise from the icon type.
	 * @param {number|null} code WMO weather code
	 * @param {string} type weather type, as in wi-<type>
	 * @returns {string} the name, or "" when not known
	 */
	conditionName (code, type) {
		if (typeof code === "number" && !isNaN(code)) {
			// WMO weather codes, grouped as phosphor groups them.
			if (code === 0) return "Clear";
			if (code <= 2) return "Partly cloudy";
			if (code === 3) return "Cloudy";
			if (code === 45 || code === 48) return "Fog";
			if (code === 56 || code === 57) return "Freezing drizzle";
			if (code >= 51 && code <= 55) return "Drizzle";
			if (code === 66 || code === 67) return "Freezing rain";
			if (code >= 61 && code <= 65) return "Rain";
			if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Snow";
			if (code >= 80 && code <= 82) return "Showers";
			if (code >= 95) return "Thunderstorm";
		}
		// Other providers: from the icon type, which says less.
		const t = type || "";
		if (/sandstorm|dust/.test(t)) return "Dust";
		if (/thunder|storm|lightning/.test(t)) return "Thunderstorm";
		if (/hail/.test(t)) return "Hail";
		if (/sleet/.test(t)) return "Sleet";
		if (/rain-mix/.test(t)) return "Rain and snow";
		if (/snow/.test(t)) return "Snow";
		if (/sprinkle/.test(t)) return "Drizzle";
		if (/shower/.test(t)) return "Showers";
		if (/rain/.test(t)) return "Rain";
		if (/fog/.test(t)) return "Fog";
		if (/haze|smoke/.test(t)) return "Haze";
		if (/wind/.test(t)) return "Windy";
		if (/overcast/.test(t) || /^cloud/.test(t)) return "Cloudy";
		if (/cloud/.test(t)) return "Partly cloudy";
		if (/sunny|clear/.test(t)) return "Clear";
		return "";
	},

	/**
	 * A pressure change in hPa as shown, signed, in the given units: "+1.2" (hPa),
	 * "-0.04" (inHg), "+0.9" (mmHg).
	 * @param {number|null} change hPa
	 * @param {string} units "hPa", "inHg" or "mmHg"
	 * @returns {string} the change, or "" when not known
	 */
	pressureChangeText (change, units) {
		if (typeof change !== "number" || isNaN(change)) return "";
		let v;
		switch (units) {
			case "inHg":
				v = (change * 0.0295299830714).toFixed(2);
				break;
			case "mmHg":
				v = (change * 0.750061683).toFixed(1);
				break;
			default:
				v = change.toFixed(1);
		}
		if (Number(v) === 0) return "±0";
		return Number(v) > 0 ? `+${v}` : v.replace("-", "−");
	},

	/**
	 * The name of a pressure unit as shown.
	 * @param {string} units "hPa", "inHg" or "mmHg"
	 * @returns {string} the unit
	 */
	pressureUnitName (units) {
		return units === "inHg" || units === "mmHg" ? units : "hPa";
	},

	/**
	 * Convert wind (from m/s) to beaufort scale
	 * @param {number} speedInMS the windspeed you want to convert
	 * @returns {number} the speed in beaufort
	 */
	beaufortWindSpeed (speedInMS) {
		const windInKmh = this.convertWind(speedInMS, "kmh");
		const speeds = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117, 1000];
		for (const [index, speed] of speeds.entries()) {
			if (speed > windInKmh) {
				return index;
			}
		}
		return 12;
	},

	/**
	 * Convert a value in a given unit to a string with a converted
	 * value and a postfix matching the output unit system.
	 * @param {number} value - The value to convert.
	 * @param {string} valueUnit - The unit the values has. Default is mm.
	 * @param {string} outputUnit - The unit system (imperial/metric) the return value should have.
	 * @returns {string} - A string with tha value and a unit postfix.
	 */
	convertPrecipitationUnit (value, valueUnit, outputUnit) {
		if (valueUnit === "%") return `${value.toFixed(0)} ${valueUnit}`;

		let convertedValue = value;
		let conversionUnit = valueUnit;
		if (outputUnit === "imperial") {
			convertedValue = this.convertPrecipitationToInch(value, valueUnit);
			conversionUnit = "in";
		} else {
			conversionUnit = valueUnit ? valueUnit : "mm";
		}

		return `${convertedValue.toFixed(2)} ${conversionUnit}`;
	},

	/**
	 * Convert precipitation value into inch
	 * @param {number} value the precipitation value for convert
	 * @param {string} valueUnit can be 'mm' or 'cm'
	 * @returns {number} the converted precipitation value
	 */
	convertPrecipitationToInch (value, valueUnit) {
		if (valueUnit && valueUnit.toLowerCase() === "cm") return value * 0.3937007874;
		else return value * 0.03937007874;
	},

	/**
	 * Convert temp (from degrees C) into imperial or metric unit depending on
	 * your config
	 * @param {number} tempInC the temperature in celsius you want to convert
	 * @param {string} unit can be 'imperial' or 'metric'
	 * @returns {number} the converted temperature
	 */
	convertTemp (tempInC, unit) {
		return unit === "imperial" ? tempInC * 1.8 + 32 : tempInC;
	},

	/**
	 * The other temperature units, for bothUnits: metric for imperial and the reverse.
	 * @param {string} units "imperial" or "metric"
	 * @returns {string} the other one
	 */
	otherTempUnits (units) {
		return units === "imperial" ? "metric" : "imperial";
	},

	/**
	 * The other pressure units, for bothUnits: hPa for inHg, inHg for hPa or mmHg.
	 * @param {string} units "hPa", "inHg" or "mmHg"
	 * @returns {string} the other one
	 */
	otherPressureUnits (units) {
		return units === "inHg" ? "hPa" : "inHg";
	},

	/**
	 * The other wind units, for bothUnits: km/h for mph, mph for anything else.
	 * Beaufort has no pair: null.
	 * @param {string} units "imperial", "kmh", "metric", "knots" or "beaufort"
	 * @returns {string|null} the other one
	 */
	otherWindUnits (units) {
		if (units === "beaufort") return null;
		return units === "imperial" ? "kmh" : "imperial";
	},

	/**
	 * The short name of wind units as shown.
	 * @param {string} units "imperial", "kmh", "metric", "knots" or "beaufort"
	 * @returns {string} mph, km/h, m/s, kn or Bft
	 */
	windUnitName (units) {
		return { imperial: "mph", kmh: "km/h", knots: "kn", beaufort: "Bft" }[units] || "m/s";
	},

	/**
	 * Convert wind speed into another unit.
	 * @param {number} windInMS the windspeed in meter/sec you want to convert
	 * @param {string} unit can be 'beaufort', 'kmh', 'knots, 'imperial' (mph)
	 * or 'metric' (mps)
	 * @returns {number} the converted windspeed
	 */
	convertWind (windInMS, unit) {
		switch (unit) {
			case "beaufort":
				return this.beaufortWindSpeed(windInMS);
			case "kmh":
				return (windInMS * 3600) / 1000;
			case "knots":
				return windInMS * 1.943844;
			case "imperial":
				return windInMS * 2.2369362920544;
			case "metric":
			default:
				return windInMS;
		}
	},

	/*
	 * Convert the wind direction cardinal to value
	 */
	convertWindDirection (windDirection) {
		const windCardinals = {
			N: 0,
			NNE: 22,
			NE: 45,
			ENE: 67,
			E: 90,
			ESE: 112,
			SE: 135,
			SSE: 157,
			S: 180,
			SSW: 202,
			SW: 225,
			WSW: 247,
			W: 270,
			WNW: 292,
			NW: 315,
			NNW: 337
		};

		return windCardinals.hasOwnProperty(windDirection) ? windCardinals[windDirection] : null;
	},

	convertWindToMetric (mph) {
		return mph / 2.2369362920544;
	},

	convertWindToMs (kmh) {
		return kmh * 0.27777777777778;
	},

	calculateFeelsLike (temperature, windSpeed, humidity) {
		const windInMph = this.convertWind(windSpeed, "imperial");
		const tempInF = this.convertTemp(temperature, "imperial");
		let feelsLike = tempInF;

		if (windInMph > 3 && tempInF < 50) {
			feelsLike = Math.round(35.74 + 0.6215 * tempInF - 35.75 * Math.pow(windInMph, 0.16) + 0.4275 * tempInF * Math.pow(windInMph, 0.16));
		} else if (tempInF > 80 && humidity > 40) {
			feelsLike
				= -42.379
				+ 2.04901523 * tempInF
				+ 10.14333127 * humidity
				- 0.22475541 * tempInF * humidity
				- 6.83783 * Math.pow(10, -3) * tempInF * tempInF
				- 5.481717 * Math.pow(10, -2) * humidity * humidity
				+ 1.22874 * Math.pow(10, -3) * tempInF * tempInF * humidity
				+ 8.5282 * Math.pow(10, -4) * tempInF * humidity * humidity
				- 1.99 * Math.pow(10, -6) * tempInF * tempInF * humidity * humidity;
		}

		return ((feelsLike - 32) * 5) / 9;
	},

	/**
	 * Converts the Weather Object's values into imperial unit
	 * @param {object} weatherObject the weather object
	 * @returns {object} the weather object with converted values to imperial
	 */
	convertWeatherObjectToImperial (weatherObject) {
		if (!weatherObject || Object.keys(weatherObject).length === 0) return null;

		let imperialWeatherObject = { ...weatherObject };

		if (imperialWeatherObject) {
			if (imperialWeatherObject.feelsLikeTemp) imperialWeatherObject.feelsLikeTemp = this.convertTemp(imperialWeatherObject.feelsLikeTemp, "imperial");
			if (imperialWeatherObject.maxTemperature) imperialWeatherObject.maxTemperature = this.convertTemp(imperialWeatherObject.maxTemperature, "imperial");
			if (imperialWeatherObject.minTemperature) imperialWeatherObject.minTemperature = this.convertTemp(imperialWeatherObject.minTemperature, "imperial");
			if (imperialWeatherObject.precipitationAmount) imperialWeatherObject.precipitationAmount = this.convertPrecipitationToInch(imperialWeatherObject.precipitationAmount, imperialWeatherObject.precipitationUnits);
			if (imperialWeatherObject.temperature) imperialWeatherObject.temperature = this.convertTemp(imperialWeatherObject.temperature, "imperial");
			if (imperialWeatherObject.windSpeed) imperialWeatherObject.windSpeed = this.convertWind(imperialWeatherObject.windSpeed, "imperial");
		}

		return imperialWeatherObject;
	}
};

if (typeof module !== "undefined") {
	module.exports = WPWeatherUtils;
}
