/* global WPWeatherProvider, WPWeatherUtils, WPPressureTendency, WPDayAlerts, formatTime, performWebRequest */

Module.register("MMM-WeatherDeluxe", {
	// Default module config.
	defaults: {
		weatherProvider: "openmeteo",
		roundTemp: false,
		type: "current", // current, forecast, daily (equivalent to forecast), hourly (only with OpenWeatherMap /onecall endpoint)
		lang: config.language,
		units: config.units,
		tempUnits: config.units,
		bothUnits: false, // show °F and °C (and two pressure units) in one module; tempUnits comes first
		windUnits: config.units,
		timeFormat: config.timeFormat,
		updateInterval: 10 * 60 * 1000, // every 10 minutes
		animationSpeed: 1000,
		showFeelsLike: true,
		showCondition: false, // name the weather under the temperature: "Rain", "Drizzle", "Partly cloudy"...
		showHumidity: "none", // this is now a string; see current.njk
		showIndoorHumidity: false,
		showIndoorTemperature: false,
		allowOverrideNotification: false,
		showPeriod: true,
		showPeriodUpper: false,
		showPrecipitationAmount: false,
		showPrecipitationProbability: false,
		showUVIndex: false,
		showSun: true,
		showWindDirection: true,
		showWindDirectionAsArrow: false,
		degreeLabel: false,
		decimalSymbol: ".",
		maxNumberOfDays: 5,
		maxEntries: 5,
		ignoreToday: false,
		fade: true,
		fadePoint: 0.25, // Start on 1/4th of the list.
		initialLoadDelay: 0, // 0 seconds delay
		appendLocationNameToHeader: true,
		calendarClass: "calendar",
		tableClass: "small",
		onlyTemp: false,
		colored: false,
		absoluteDates: false,
		hourlyForecastIncrements: 1,
		showPressure: true, // sea-level pressure with a trend arrow, on type "current"
		pressureLat: null, // where to read the pressure; null: the lat of the weather config
		pressureLon: null, // null: the lon of the weather config
		pressureUnits: null, // "hPa", "inHg" or "mmHg"; null: inHg with imperial tempUnits, hPa otherwise
		pressureTrendHours: 3, // compare with this many hours ago
		pressureSteadyThreshold: 1, // hPa, simple arrow only: a smaller change either way is steady
		pressureFastThreshold: 3, // hPa, simple arrow only: this much or more is ⇈ or ⇊
		// How to show the trend: "simple" (five arrows: ⇈ ↑ → ↓ ⇊), "advanced" (nine
		// WMO-inspired patterns, e.g. ↑↓ rising then falling, ↓→ falling more slowly),
		// or "chart" (a small graph of the readings over pressureTrendHours).
		pressureTrendDisplay: "simple",
		showPressureChange: true, // the change over pressureTrendHours after the arrow, e.g. "+1.2/3h"
		showPressureDescription: false, // a line under it naming the pattern, e.g. "Rising more slowly"
		showPressureInterpretation: false, // a short, cautious note on what the pattern can mean
		pressureResolution: "15min", // "15min": Open-Meteo's 15-minute values (real ones in the US and parts of Europe); "hourly": hourly only
		showPressureRapid: true, // flag "rising rapidly" / "falling rapidly" (US rule: 2.03 hPa, 0.06 inHg, or more in the last hour)
		pressureOnly: false, // with type "current": show only the pressure line
		animateIcons: false, // true: animate the big icon of type "current" (forecast and hourly lists stay still)
		cloudSpeed: 1, // how fast clouds and fog float across: 1 default (near clouds cross in about 33 s), 2 twice as fast, 0.5 half
		showAlerts: false, // forecast only: tag each day with its weather alerts; needs MMM-NOAAAlerts on the mirror
		alertRotateInterval: 6000, // ms each alert stays up on a day that has several
		alertColorBy: null, // "event" or "severity"; null: the same as MMM-NOAAAlerts
		showAlertTimes: true, // when the alert is in effect that day: "all day", "from 10 pm", "4 am–7 pm"
		showAlertSeverity: false // name the severity in the tag: "Wind Advisory (Moderate)"
	},

	// Module properties.
	weatherProvider: null,

	// Can be used by the provider to display location of event if nothing else is specified
	firstEvent: null,

	// The alerts from MMM-NOAAAlerts, and how many times the tags have rotated.
	alerts: [],
	alertStep: 0,

	// Define required scripts.
	getStyles () {
		return ["font-awesome.css", "weather-icons.css", this.file("MMM-WeatherDeluxe.css")];
	},

	// Return the scripts that are necessary for the weather module.
	getScripts () {
		return ["moment.js", this.file("compat.js"), this.file("weatherutils.js"), this.file("pressuretendency.js"), this.file("dayalerts.js"), this.file("weatherobject.js"), this.file("providers/overrideWrapper.js"), this.file("weatherprovider.js"), "suncalc.js", this.file(`providers/${this.config.weatherProvider.toLowerCase()}.js`)];
	},

	// Override getHeader method.
	getHeader () {
		if (this.config.appendLocationNameToHeader && this.weatherProvider) {
			if (this.data.header) return `${this.data.header} ${this.weatherProvider.fetchedLocation()}`;
			else return this.weatherProvider.fetchedLocation();
		}

		return this.data.header ? this.data.header : "";
	},

	// Start the weather module.
	start () {
		moment.locale(this.config.lang);

		if (this.config.useKmh) {
			Log.warn("Your are using the deprecated config values 'useKmh'. Please switch to windUnits!");
			this.windUnits = "kmh";
		} else if (this.config.useBeaufort) {
			Log.warn("Your are using the deprecated config values 'useBeaufort'. Please switch to windUnits!");
			this.windUnits = "beaufort";
		}
		if (typeof this.config.showHumidity === "boolean") {
			Log.warn("[weather] Deprecation warning: Please consider updating showHumidity to the new style (config string).");
			this.config.showHumidity = this.config.showHumidity ? "wind" : "none";
		}

		if (!this.config.pressureUnits) {
			this.config.pressureUnits = this.config.tempUnits === "imperial" ? "inHg" : "hPa";
		}
		this.config.pressureUnits = WPWeatherUtils.pressureUnitName(this.config.pressureUnits);

		// Initialize the weather provider.
		this.weatherProvider = WPWeatherProvider.initialize(this.config.weatherProvider, this);

		// Let the weather provider know we are starting.
		this.weatherProvider.start();

		// Add custom filters
		this.addFilters();

		if (this.showsAlerts()) {
			setInterval(() => this.rotateAlerts(), Math.max(1000, Number(this.config.alertRotateInterval) || 6000));
		}

		// Schedule the first update.
		this.scheduleUpdate(this.config.initialLoadDelay);
	},

	// Override notification handler.
	notificationReceived (notification, payload, sender) {
		if (notification === "CALENDAR_EVENTS") {
			const senderClasses = sender.data.classes.toLowerCase().split(" ");
			if (senderClasses.indexOf(this.config.calendarClass.toLowerCase()) !== -1) {
				this.firstEvent = null;
				for (let event of payload) {
					if (event.location || event.geo) {
						this.firstEvent = event;
						Log.debug("First upcoming event with location: ", event);
						break;
					}
				}
			}
		} else if (notification === "INDOOR_TEMPERATURE") {
			this.indoorTemperature = String(payload); // rounded when shown, after converting; a string so that 0 shows too
			this.updateDom(300);
		} else if (notification === "INDOOR_HUMIDITY") {
			this.indoorHumidity = this.roundValue(payload);
			this.updateDom(300);
		} else if (notification === "CURRENT_WEATHER_OVERRIDE" && this.config.allowOverrideNotification) {
			this.weatherProvider.notificationReceived(payload);
		} else if (notification === "NOAA_ALERTS_UPDATED" && this.showsAlerts()) {
			this.alerts = Array.isArray(payload?.alerts) ? payload.alerts : [];
			// Before the forecast is in, its own redraw shows them (see fetchPressure).
			if (this.weatherProvider.weatherForecast()) this.updateDom(0);
		}
	},

	showsAlerts () {
		return this.config.showAlerts && ["daily", "forecast"].includes(this.config.type.toLowerCase());
	},

	// The alerts for one forecast day, ready for the template.
	alertsFor (weather) {
		if (!this.showsAlerts() || !weather?.date) return [];
		const [year, month, day] = [weather.date.year(), weather.date.month(), weather.date.date()];
		const [start, end] = [new Date(year, month, day), new Date(year, month, day + 1)];
		return WPDayAlerts.forDay(this.alerts, start, end).map((alert) => {
			const color = WPDayAlerts.color(alert, this.config.alertColorBy);
			return {
				event: alert.event,
				severity: alert.severity,
				time: this.config.showAlertTimes ? WPDayAlerts.timeText(alert, start, end, this.config.timeFormat) : "",
				color,
				textColor: WPDayAlerts.textColor(color)
			};
		});
	},

	// Fade every day that has several alerts on to its next one.
	rotateAlerts () {
		this.alertStep++;
		const root = document.getElementById(this.identifier);
		if (!root) return;
		for (const stack of root.querySelectorAll(".day-alerts")) {
			const tags = [...stack.children];
			tags.forEach((tag, i) => tag.classList.toggle("active", i === this.alertStep % tags.length));
		}
	},

	// Select the template depending on the display type.
	getTemplate () {
		switch (this.config.type.toLowerCase()) {
			case "current":
				return "current.njk";
			case "hourly":
				return "hourly.njk";
			case "daily":
			case "forecast":
				return "forecast.njk";
			//Make the invalid values use the "Loading..." from forecast
			default:
				return "forecast.njk";
		}
	},

	// Add all the data to the template.
	getTemplateData () {
		const currentData = this.weatherProvider.currentWeather();
		const pressureData = this.config.type.toLowerCase() === "current" ? this.pressure : null;
		const forecastData = this.weatherProvider.weatherForecast();

		// Skip some hourly forecast entries if configured
		const hourlyData = this.weatherProvider.weatherHourly()?.filter((e, i) => (i + 1) % this.config.hourlyForecastIncrements === this.config.hourlyForecastIncrements - 1);

		// The alerts column is there only while a day on the list has an alert.
		const shownDays = (forecastData ?? []).slice(this.config.ignoreToday ? 1 : 0).slice(0, this.config.maxNumberOfDays);

		return {
			config: this.config,
			hasAlerts: shownDays.some((day) => this.alertsFor(day).length > 0),
			alertStep: this.alertStep,
			current: currentData,
			pressure: pressureData,
			forecast: forecastData,
			hourly: hourlyData,
			indoor: {
				humidity: this.indoorHumidity,
				temperature: this.indoorTemperature
			}
		};
	},

	// What to do when the weather provider has new information available?
	updateAvailable () {
		Log.log("[MMM-WeatherDeluxe] New weather information available.");
		this.updateDom(0);
		this.scheduleUpdate();

		if (this.weatherProvider.currentWeather()) {
			this.sendNotification("CURRENTWEATHER_TYPE", { type: this.weatherProvider.currentWeather().weatherType.replace("-", "_") });
		}

		const notificationPayload = {
			currentWeather: this.config.units === "imperial"
				? WPWeatherUtils.convertWeatherObjectToImperial(this.weatherProvider?.currentWeatherObject?.simpleClone()) ?? null
				: this.weatherProvider?.currentWeatherObject?.simpleClone() ?? null,
			forecastArray: this.config.units === "imperial"
				? this.weatherProvider?.weatherForecastArray?.map((ar) => WPWeatherUtils.convertWeatherObjectToImperial(ar.simpleClone())) ?? []
				: this.weatherProvider?.weatherForecastArray?.map((ar) => ar.simpleClone()) ?? [],
			hourlyArray: this.config.units === "imperial"
				? this.weatherProvider?.weatherHourlyArray?.map((ar) => WPWeatherUtils.convertWeatherObjectToImperial(ar.simpleClone())) ?? []
				: this.weatherProvider?.weatherHourlyArray?.map((ar) => ar.simpleClone()) ?? [],
			pressure: this.pressure ?? null,
			locationName: this.weatherProvider?.fetchedLocationName,
			providerName: this.weatherProvider.providerName
		};

		this.sendNotification("WEATHER_UPDATED", notificationPayload);
	},

	scheduleUpdate (delay = null) {
		let nextLoad = this.config.updateInterval;
		if (delay !== null && delay >= 0) {
			nextLoad = delay;
		}

		setTimeout(() => {
			switch (this.config.type.toLowerCase()) {
				case "current":
					this.weatherProvider.fetchCurrentWeather();
					this.fetchPressure();
					break;
				case "hourly":
					this.weatherProvider.fetchWeatherHourly();
					break;
				case "daily":
				case "forecast":
					this.weatherProvider.fetchWeatherForecast();
					break;
				default:
					Log.error(`Invalid type ${this.config.type} configured (must be one of 'current', 'hourly', 'daily' or 'forecast')`);
			}
		}, nextLoad);
	},

	/*
	 * Sea-level pressure now and its change over the last pressureTrendHours hours,
	 * from Open-Meteo (free, no key) at pressureLat/pressureLon, or lat/lon.
	 * Independent of the weather provider, so it works with all of them.
	 */
	fetchPressure () {
		const lat = this.config.pressureLat ?? this.config.lat;
		const lon = this.config.pressureLon ?? this.config.lon;
		if (!this.config.showPressure && !this.config.pressureOnly) return;
		if (lat === undefined || lat === null || lon === undefined || lon === null) {
			if (!this.pressureWarned) {
				Log.warn("[MMM-WeatherDeluxe] No lat/lon in the config: set pressureLat and pressureLon to show the pressure.");
				this.pressureWarned = true;
			}
			return;
		}
		const hours = this.config.pressureTrendHours;
		/*
		 * Hourly values from before the window (to interpolate its start), plus the
		 * current reading; and with pressureResolution "15min" the 15-minute values
		 * too, used whenever enough of them come back.
		 */
		const quarter = this.config.pressureResolution === "hourly" ? ""
			: `&minutely_15=pressure_msl&past_minutely_15=${hours * 4 + 2}&forecast_minutely_15=1`;
		const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
			+ `&timeformat=unixtime&timezone=auto&current=pressure_msl&hourly=pressure_msl&past_hours=${hours + 2}&forecast_hours=1${quarter}`;
		performWebRequest(url, "json")
			.then((data) => {
				const now = data?.current?.pressure_msl;
				const nowTime = data?.current?.time;
				if (typeof now !== "number" || typeof nowTime !== "number") return;
				this.pressure = this.pressureFrom(now, nowTime, data?.hourly, data?.minutely_15);
				/*
				 * Redraw only once the weather is in; the weather's own redraw shows the pressure
				 * otherwise. And without a fade: MagicMirror builds the new content when the
				 * redraw starts, so a faded redraw that began before the weather arrived would
				 * land after it and put "Loading …" back.
				 */
				if (this.weatherProvider?.currentWeather()) this.updateDom(0);
			})
			.catch((error) => Log.error("[MMM-WeatherDeluxe] Could not load pressure ... ", error));
	},

	/**
	 * The pressure, its change and tendency, from the current reading and the hourly
	 * series. The calculation is in pressuretendency.js; this only adds what the
	 * display needs.
	 * @param {number} now hPa
	 * @param {number} nowTime unix seconds
	 * @param {{time: number[], pressure_msl: (number|null)[]}} [hourly] Open-Meteo's hourly series
	 * @param {{time: number[], pressure_msl: (number|null)[]}} [quarter] its 15-minute series
	 * @returns {object} { now, change, trend, code, shape, arrow, description, ... }
	 */
	pressureFrom (now, nowTime, hourly, quarter) {
		const hours = this.config.pressureTrendHours;
		const toReadings = (series) => (Array.isArray(series?.time) ? series.time : [])
			.map((time, i) => ({ t: (time - nowTime) / 3600, p: series.pressure_msl?.[i] }))
			.filter((r) => typeof r.p === "number" && r.t >= -hours - 1 && r.t <= 0.01);
		// The 15-minute values when at least two thirds of the window came back, else the hourly ones.
		let readings = toReadings(quarter);
		if (readings.length < hours * 4 * 2 / 3) readings = toReadings(hourly);
		readings.push({ t: 0, p: now });
		const result = WPPressureTendency.analyze(readings, {
			hours,
			steady: this.config.pressureSteadyThreshold,
			fast: this.config.pressureFastThreshold
		});
		const pressure = { now, change: null, trend: null };
		if (!result) return pressure;
		const info = WPPressureTendency.CODES[result.code];
		return Object.assign(pressure, result, {
			arrow: info.arrow,
			description: WPPressureTendency.SHAPES[result.shape] || info.description,
			wmo: info.wmo,
			interpretation: WPPressureTendency.interpretation(result),
			changeText: WPWeatherUtils.pressureChangeText(result.change, this.config.pressureUnits),
			rapidText: result.rapid ? `${result.rapid === "rising" ? "▲" : "▼"} rapid` : "",
			history: WPPressureTendency.clean(readings, hours).filter((r) => r.t >= -hours),
			chart: this.config.pressureTrendDisplay === "chart" ? WPPressureTendency.chartSvg(readings, hours) : ""
		});
	},

	roundValue (temperature) {
		const decimals = this.config.roundTemp ? 0 : 1;
		const roundValue = parseFloat(temperature).toFixed(decimals);
		return roundValue === "-0" ? 0 : roundValue;
	},

	addFilters () {
		this.nunjucksEnvironment().addFilter(
			"formatTime",
			function (date) {
				return formatTime(this.config, date);
			}.bind(this)
		);

		this.nunjucksEnvironment().addFilter(
			"unit",
			function (value, type, valueUnit) {
				let formattedValue;
				if (type === "temperature") {
					formattedValue = `${this.roundValue(WPWeatherUtils.convertTemp(parseFloat(value), this.config.tempUnits))}°`;
					if (this.config.degreeLabel) {
						if (this.config.tempUnits === "metric") {
							formattedValue += "C";
						} else if (this.config.tempUnits === "imperial") {
							formattedValue += "F";
						} else {
							formattedValue += "K";
						}
					}
				} else if (type === "precip") {
					if (value === null || isNaN(value)) {
						formattedValue = "";
					} else {
						formattedValue = WPWeatherUtils.convertPrecipitationUnit(value, valueUnit, this.config.units);
					}
				} else if (type === "humidity") {
					formattedValue = `${value}%`;
				} else if (type === "pressure") {
					formattedValue = WPWeatherUtils.pressureNumber(value, this.config.pressureUnits);
				} else if (type === "wind") {
					formattedValue = WPWeatherUtils.convertWind(value, this.config.windUnits);
				}
				return formattedValue;
			}.bind(this)
		);

		/*
		 * bothUnits: a temperature (in °C) in the first units (tempUnits) or the second
		 * (the other one), with its letter when label is true or degreeLabel is on.
		 */
		this.nunjucksEnvironment().addFilter("wdTemp", (value, which = "first", label = false) => {
			const units = which === "second" ? WPWeatherUtils.otherTempUnits(this.config.tempUnits) : this.config.tempUnits;
			let text = `${this.roundValue(WPWeatherUtils.convertTemp(parseFloat(value), units))}°`;
			if (label || this.config.degreeLabel) text += units === "imperial" ? "F" : "C";
			return text;
		});
		// bothUnits: the wind speed, and the units' name, in the first or second units.
		this.nunjucksEnvironment().addFilter("wdWindUnits", (which = "first") => (which === "second" ? WPWeatherUtils.otherWindUnits(this.config.windUnits) : this.config.windUnits));
		this.nunjucksEnvironment().addFilter("wdWind", (ms, units) => Math.round(WPWeatherUtils.convertWind(ms, units)));
		this.nunjucksEnvironment().addFilter("wdWindUnitName", (units) => WPWeatherUtils.windUnitName(units));
		// bothUnits: the pressure number, and the units' name, in the first or second units.
		this.nunjucksEnvironment().addFilter("wdPressure", (hPa, which = "first") => WPWeatherUtils.pressureNumber(hPa, which === "second" ? WPWeatherUtils.otherPressureUnits(this.config.pressureUnits) : this.config.pressureUnits));
		this.nunjucksEnvironment().addFilter("wdPressureUnits", (which = "first") => (which === "second" ? WPWeatherUtils.otherPressureUnits(this.config.pressureUnits) : this.config.pressureUnits));
		this.nunjucksEnvironment().addFilter("wdAlerts", (weather) => this.alertsFor(weather));
		this.nunjucksEnvironment().addFilter("wdCondition", (weather) => WPWeatherUtils.conditionName(weather?.weatherCode, weather?.weatherType));
		this.nunjucksEnvironment().addFilter("wdIconClasses", (type, animate, code) => WPWeatherUtils.iconClasses(type, Boolean(animate), code));
		this.nunjucksEnvironment().addFilter("wdIconInner", (type, animate, code) => WPWeatherUtils.iconInner(type, Boolean(animate), this.config.cloudSpeed, code));

		this.nunjucksEnvironment().addFilter(
			"roundValue",
			function (value) {
				return this.roundValue(value);
			}.bind(this)
		);

		this.nunjucksEnvironment().addFilter(
			"decimalSymbol",
			function (value) {
				return value.toString().replace(/\./g, this.config.decimalSymbol);
			}.bind(this)
		);

		this.nunjucksEnvironment().addFilter(
			"calcNumSteps",
			function (forecast) {
				return Math.min(forecast.length, this.config.maxNumberOfDays);
			}.bind(this)
		);

		this.nunjucksEnvironment().addFilter(
			"calcNumEntries",
			function (dataArray) {
				return Math.min(dataArray.length, this.config.maxEntries);
			}.bind(this)
		);

		this.nunjucksEnvironment().addFilter(
			"opacity",
			function (currentStep, numSteps) {
				if (this.config.fade && this.config.fadePoint < 1) {
					if (this.config.fadePoint < 0) {
						this.config.fadePoint = 0;
					}
					const startingPoint = numSteps * this.config.fadePoint;
					const numFadesteps = numSteps - startingPoint;
					if (currentStep >= startingPoint) {
						return 1 - (currentStep - startingPoint) / numFadesteps;
					} else {
						return 1;
					}
				} else {
					return 1;
				}
			}.bind(this)
		);
	}
});
