/*
 * Weather alerts on the forecast days: which alerts (from MMM-NOAAAlerts'
 * NOAA_ALERTS_UPDATED notification) are in effect on a day, when, and how to color them.
 */
const WPDayAlerts = {
	SEVERITIES: ["Extreme", "Severe", "Moderate", "Minor"],

	/**
	 * When an alert starts and ends, in ms. Without an end, the time its notice
	 * expires is used; that can be before the start, and then only the start counts.
	 * @param {object} alert { onset, ends, expires }, ISO times
	 * @returns {{start: number, end: number}|null} null without a usable start
	 */
	period (alert) {
		const start = Date.parse(alert.onset);
		if (Number.isNaN(start)) return null;
		const end = Date.parse(alert.ends || alert.expires);
		return { start, end: Number.isNaN(end) ? start : Math.max(start, end) };
	},

	/**
	 * The alerts in effect at some time on a day, most serious first, then by start.
	 * Alerts that are over are left out. Alerts of the same kind that overlap or
	 * follow straight on each other are joined into one.
	 * @param {object[]} alerts from the notification
	 * @param {Date} dayStart local midnight at the start of the day
	 * @param {Date} dayEnd local midnight at its end
	 * @param {number} now ms
	 * @returns {object[]} copies of the alerts for that day, with start and end in ms, and endKnown
	 */
	forDay (alerts, dayStart, dayEnd, now = Date.now()) {
		const rank = (alert) => {
			const i = this.SEVERITIES.indexOf(alert.severity);
			return i === -1 ? this.SEVERITIES.length : i;
		};
		const joined = [];
		(alerts || [])
			.map((alert) => ({ ...alert, ...this.period(alert), endKnown: Boolean(alert.ends) }))
			.filter((alert) => alert.event && alert.start !== undefined && (alert.end > now || alert.start > now))
			.sort((a, b) => a.start - b.start)
			.forEach((alert) => {
				const i = joined.findIndex((other) => other.event === alert.event && alert.start <= other.end);
				if (i === -1) {
					joined.push(alert);
					return;
				}
				const other = joined[i];
				const last = alert.end > other.end ? alert : other;
				joined[i] = { ...(rank(alert) < rank(other) ? alert : other), start: other.start, end: last.end, endKnown: last.endKnown };
			});
		return joined
			.filter((alert) => alert.start < dayEnd.getTime()
				&& (alert.end > dayStart.getTime() || alert.start >= dayStart.getTime()))
			.sort((a, b) => rank(a) - rank(b) || a.start - b.start);
	},

	/**
	 * When an alert from forDay is in effect on that day: "all day", "from 10 pm",
	 * "until 7 am" or "4 am–7 pm". Without a known end, no end is shown.
	 * @param {object} alert from forDay
	 * @param {Date} dayStart local midnight at the start of the day
	 * @param {Date} dayEnd local midnight at its end
	 * @param {number} timeFormat 12 or 24
	 * @returns {string} the text, or "" when only an unsure end could be shown
	 */
	timeText (alert, dayStart, dayEnd, timeFormat) {
		const starts = alert.start > dayStart.getTime();
		const ends = alert.end < dayEnd.getTime();
		const start = this.clock(alert.start, timeFormat);
		if (ends && !alert.endKnown) return starts ? `from ${start}` : "";
		const end = this.clock(alert.end, timeFormat);
		if (starts && ends) return `${start}–${end}`;
		if (starts) return `from ${start}`;
		return ends ? `until ${end}` : "all day";
	},

	/**
	 * A short clock time: "7 am", "7:30 am", or "07:00" with a 24-hour clock.
	 * @param {number} ms the time
	 * @param {number} timeFormat 12 or 24
	 * @returns {string} the time
	 */
	clock (ms, timeFormat) {
		const date = new Date(ms);
		const [hours, minutes] = [date.getHours(), String(date.getMinutes()).padStart(2, "0")];
		if (Number(timeFormat) !== 12) return `${String(hours).padStart(2, "0")}:${minutes}`;
		return `${hours % 12 || 12}${minutes === "00" ? "" : `:${minutes}`} ${hours < 12 ? "am" : "pm"}`;
	},

	/**
	 * The tag's color.
	 * @param {object} alert from the notification
	 * @param {string|null} colorBy "event", "severity", or null to follow MMM-NOAAAlerts
	 * @returns {string} a CSS color; light grey when there is none
	 */
	color (alert, colorBy) {
		const color = colorBy === "event" ? alert.eventColor : colorBy === "severity" ? alert.severityColor : alert.color;
		return color || "#cccccc";
	},

	/**
	 * Black or white, whichever reads better on the color.
	 * @param {string} color #rrggbb; anything else gets black
	 * @returns {string} the text color
	 */
	textColor (color) {
		const m = (/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i).exec(color);
		if (!m) return "#000";
		const [r, g, b] = m.slice(1).map((hex) => {
			const c = parseInt(hex, 16) / 255;
			return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff";
	}
};

if (typeof module !== "undefined") {
	module.exports = WPDayAlerts;
}
