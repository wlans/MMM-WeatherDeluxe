/*
 * Weather alerts on the forecast days: which alerts (from MMM-NOAAAlerts'
 * NOAA_ALERTS_UPDATED notification) are in effect on a day, and how to color them.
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
	 * Alerts that are over are left out, and each kind of alert is listed once.
	 * @param {object[]} alerts from the notification
	 * @param {Date} dayStart local midnight at the start of the day
	 * @param {Date} dayEnd local midnight at its end
	 * @param {number} now ms
	 * @returns {object[]} the alerts for that day
	 */
	forDay (alerts, dayStart, dayEnd, now = Date.now()) {
		const rank = (alert) => {
			const i = this.SEVERITIES.indexOf(alert.severity);
			return i === -1 ? this.SEVERITIES.length : i;
		};
		const seen = new Set();
		return (alerts || [])
			.map((alert) => ({ alert, period: this.period(alert) }))
			.filter(({ alert, period }) => alert.event && period
				&& (period.end > now || period.start > now)
				&& period.start < dayEnd.getTime()
				&& (period.end > dayStart.getTime() || period.start >= dayStart.getTime()))
			.sort((a, b) => rank(a.alert) - rank(b.alert) || a.period.start - b.period.start)
			.map(({ alert }) => alert)
			.filter((alert) => !seen.has(alert.event) && seen.add(alert.event));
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
