# MMM-WeatherDeluxe

A copy of MagicMirror²'s built-in `weather` module (v2.29.0) with one addition: on `type: "current"` it shows the sea-level air pressure and how it changed over the last 3 hours, as an arrow, one of nine WMO-inspired patterns, or a small chart.

It runs alongside the built-in `weather` module: its classes and files have their own names.

**All the built-in providers are included** (openweathermap, openmeteo, pirateweather, weatherbit, weathergov, yr, smhi, envcanada, ukmetoffice, ukmetofficedatahub, weatherflow) and are set up exactly as for the built-in module. The default provider here is `openmeteo` (no API key needed).

The pressure and its trend always come from Open-Meteo (free, no key), whatever provider shows the rest of the weather. Few providers give past pressure readings, and this way the trend is there as soon as the mirror starts. Open-Meteo needs a latitude and longitude: it uses `lat`/`lon` from your config. Providers that work from a station or site code instead (envcanada, ukmetoffice, weatherflow) need `pressureLat` and `pressureLon` set.

## Install

```bash
cd ~/MagicMirror/modules
git clone https://github.com/wlans/MMM-WeatherDeluxe.git
```

To update later: `cd ~/MagicMirror/modules/MMM-WeatherDeluxe && git pull`.

No `npm install` needed.

## Config

```js
{
  module: "MMM-WeatherDeluxe",
  position: "top_center",
  header: "Current Weather",
  config: {
    type: "current",
    lat: 41.14,
    lon: -73.26,
    tempUnits: "imperial",
    showFeelsLike: true,
    degreeLabel: true,
    roundTemp: true
  }
},
```

All options of the built-in weather module work the same. Added options:

| Option | Default | |
|---|---|---|
| `bothUnits` | `false` | Show °F and °C in one module, for people who use both. The current weather shows both temperatures side by side with a thin line between them ("59°F │ 15°C"), the wind the same way with its units ("14 mph │ 23 km/h"; km/h goes with mph, mph with anything else, and Beaufort stays alone), the feels-like as "55°F · 13°C", and the pressure in both units ("29.74 inHg │ 1007 hPa"). The forecast gets two pairs of columns under a small header, low then high in each units ("°F low · high", "°C low · high"); the hourly list gets a second, dimmed temperature. `tempUnits` comes first, and `pressureUnits` (inHg or hPa) for the pressure. |
| `showCondition` | `false` | Name the weather under the temperature in capitals, as phosphor does: CLEAR, PARTLY CLOUDY, CLOUDY, FOG, DRIZZLE, FREEZING DRIZZLE, RAIN, FREEZING RAIN, SHOWERS, SNOW, THUNDERSTORM. For normal case, add `.MMM-WeatherDeluxe .condition { text-transform: none; }` to `custom.css`. With Open-Meteo it comes from the WMO weather code; other providers give only an icon, so the name is worked out from that (a few more: Sleet, Hail, Rain and snow, Haze, Windy). |
| `showPressure` | `true` | Show the pressure line. |
| `pressureLat`, `pressureLon` | `null` | Where to read the pressure. `null`: `lat`/`lon`. |
| `pressureUnits` | `null` | `"hPa"`, `"inHg"` or `"mmHg"`. `null`: inHg when `tempUnits` is imperial, hPa otherwise. |
| `pressureTrendHours` | `3` | Compare with this many hours ago. |
| `pressureSteadyThreshold` | `1` | hPa, simple arrow only: a smaller change either way counts as steady. |
| `pressureFastThreshold` | `3` | hPa, simple arrow only: a change this big or bigger shows ⇈ or ⇊. |
| `pressureTrendDisplay` | `"simple"` | How to show the trend: `"simple"` (five arrows), `"advanced"` (nine patterns, see below) or `"chart"` (a small graph of the readings). |
| `showPressureChange` | `true` | Show the change after the arrow, in `pressureUnits`, e.g. `+1.2/3h`. |
| `showPressureDescription` | `false` | A line under the pressure naming the pattern, e.g. "Rising more slowly". |
| `showPressureInterpretation` | `false` | A short, cautious note on what the pattern can mean. |
| `pressureResolution` | `"15min"` | `"15min"`: Open-Meteo's 15-minute values (falls back to hourly when they don't come back). `"hourly"`: hourly values only, as before. |
| `showPressureRapid` | `true` | Show a small ▲ RAPID or ▼ RAPID badge under the pressure line, after the description (or on its own line), when the pressure changed 2.03 hPa (0.06 inHg) or more in the last hour, the US observing rule. |
| `pressureOnly` | `false` | Show only the pressure line. |
| `animateIcons` | `false` | Animate the big icon of `type: "current"` as a little sky (see below). Forecast and hourly lists keep still icons. |
| `cloudSpeed` | `1` | How fast clouds and fog float across. `1`: a near cloud takes about 33 s to cross. `2` twice as fast, `0.5` half, `0.33` phosphor's own slower pace. |
| `showAlerts` | `false` | Forecast only: tag each day with the weather alerts in effect on it (see below). |
| `alertRotateInterval` | `4000` | Milliseconds each alert stays up on a day that has several. |
| `alertColorBy` | `null` | `"event"`: the National Weather Service's color for each kind of alert. `"severity"`: Extreme magenta, Severe red, Moderate orange, Minor yellow. `null`: the same as `colorBy` in MMM-NOAAAlerts. |
| `showAlertTimes` | `true` | After the tag, when the alert is in effect that day: "all day", "from 10 pm", "until 7 am" or "4 am–7 pm" (or 24-hour times, by `timeFormat`). |
| `showAlertSeverity` | `false` | Name the severity in the tag, e.g. "Wind Advisory (Moderate)". Makes the tags wider. |

## Alerts on the forecast days

With `type: "forecast"` and `showAlerts: true`, each day shows a tag for the NOAA alerts in effect at some time on it. A day with several fades from one to the next, most serious first, with a small count ("1/3"). The column is there only while a day on the list has an alert. With `fade` on, a day with an alert stays at full brightness, so the alert can be read.

The alerts come from [MMM-NOAAAlerts](https://github.com/wlans/MMM-NOAAAlerts), which has to be on the mirror too, in a version that sends `NOAA_ALERTS_UPDATED`. Set its `APIURL` to the same place as this module's `lat` and `lon`. For an alert without an end time, the time its notice expires is used, so a long one (often a flood warning) may not show on every day it lasts, and no end time is shown for it.

## Icon animations

With `animateIcons` on, the current-weather icon becomes a little animated sky, in white only. The scenes follow the weather page of [phosphor](https://github.com/melihkoray/phosphor):

| Weather | Scene |
|---|---|
| Clear day | the sun's rays turn slowly (one turn in 50 s) |
| Clear night | a crescent moon, twinkling stars, and a shooting star every 11 s |
| Partly cloudy | the sun or moon stays still while clouds float across in front of it and out of view |
| Cloudy | three layers of clouds drift right at different speeds, the far ones dimmer and slower (33, 52 and 93 s to cross at `cloudSpeed: 1`) |
| Windy and cloudy | the same clouds, about twice as fast |
| Windy, no clouds | thin streaks blow across |
| Rain, showers, sleet | slanted drops fall from a cloud deck |
| Drizzle | fewer, shorter, slower drops |
| Snow | flakes of two sizes sway as they fall from a cloud deck |
| Thunder | rain, plus lightning about every 4 s from any cloud, near or far, in no set order; the bolt travels with its cloud and the cloud lights up |
| Fog, haze, dust, smoke, sandstorm | soft wisps of mist drift slowly back and forth over a faint haze; in day or night fog a dim sun or moon shows through |

Every weather type the providers send has a scene, except a tornado (the stock tornado icon) and no data (`na`).

With Open-Meteo the scene for fog, drizzle, rain, snow and storms comes from the WMO weather code, as the `showCondition` name does, not from the icon. Open-Meteo's icons are rough: heavy drizzle and heavy rain get the thunderstorm icon, light rain the drizzle one. So all drizzle (freezing too) shows drizzle, all rain and showers show rain, snow showers show snow, and lightning shows only for thunderstorms. Other providers send only an icon, so their scene still comes from that.

Clouds are filled, with a thin lit rim, so they pass in front of the sun and moon. Things fade out at the sides of the icon instead of being cut off.

They are plain CSS, so they cost the Pi very little. If the system asks for reduced motion, the scenes stay still and the rain, snow and lightning are hidden.

## Examples

`examples/index.html` shows the module with made-up weather: every scene, every pressure pattern in all three displays, and the options as switches. To open it, serve the module folder and visit http://localhost:8766/examples/ (it loads the icon font from the web):

```bash
cd MMM-WeatherDeluxe && python3 -m http.server 8766
```

## The pressure trend

The trend is worked out in `pressuretendency.js`, apart from the display. It follows the standards weather stations use as closely as model data allows: the WMO's "characteristic of pressure tendency" (code table 0200, the 3-hour tendency in US and international weather reports) and the US rule for "pressure rising/falling rapidly" (Federal Meteorological Handbook No. 1).

- **Readings**: Open-Meteo's sea-level pressure every 15 minutes over the last `pressureTrendHours` (3 by default), about 13 readings, or hourly values with `pressureResolution: "hourly"` or where 15-minute values aren't available.
- **Net change** (the WMO "ppp"): now minus 3 hours ago, read between readings where needed. It is shown after the arrow with `showPressureChange`.
- **Same, higher or lower**: as in a WMO report, the pressure is "the same" only when the change is under 0.1 hPa, the data's resolution. There is no wider steady band for the code: +0.3 hPa is code 2, rising.
- **Shape**: a curve (quadratic, least squares) through the readings. Its slope at the start and at the end of the window shows whether the pressure sped up or slowed down. A reversal needs a dip or peak in the readings themselves, with at least 0.3 hPa (15-minute data) or 0.5 hPa (hourly) on both sides.
- **Unsteady**: a curve bends only once. If the last hour of readings goes against it (down, up and down again), the pattern is reported as the WMO reports an unsteady trace: by the net change only (2 or 7, "rising/falling, unsteadily").
- **Rapid** (US rule): 2.03 hPa (0.06 inHg) or more in the last hour shows a ▲ RAPID or ▼ RAPID badge, and the simple arrow becomes ⇈ or ⇊. Hourly data can miss it: it needs readings within the hour.
- **Missing readings** are skipped. With fewer than three readings, or less than 60 % of the window covered, it falls back to a straight line (rising, same or falling only). With fewer than two, or less than half the window, no trend is shown.

### `pressureTrendDisplay: "simple"` (the default)

| Arrow | Change over 3 hours | What it can mean |
|---|---|---|
| ⇈ | rising 3 hPa or more | improving, sometimes with a brisk wind |
| ↑ | rising 1 to 3 hPa | often settled or improving |
| → (dimmed) | less than 1 hPa either way | little change likely soon |
| ↓ | falling 1 to 3 hPa | may turn more unsettled |
| ⇊ | falling 3 hPa or more | a change, often windier or unsettled, is more likely |

The standards have no steady or fast band for a display like this, so the simple arrows keep theirs (`pressureSteadyThreshold`, `pressureFastThreshold`; for Davis-style bands use 0.7 and 2). These bands are used for the simple arrow only: the advanced arrow, the chart and the description line go by the shape of the curve, so a rise that has leveled off reads "Rising, then steady", not "rising fast". (`showPressureTrendText`, which added "rising fast" and so on as a word, is gone for that reason; an old config that still sets it is ignored.) A rapid change by the US rule always shows ⇈ or ⇊. One more difference from before: when the pressure turned round within the window and has come back to about where it started (patterns 0 and 5 below), the arrow shows the way it is going now. Previously it showed the net change only.

### `pressureTrendDisplay: "advanced"`

Nine patterns, inspired by the WMO's "characteristic of pressure tendency" (code table 0200):

| Code | Arrow | Pattern | Also covers (as in the WMO table) |
|---|---|---|---|
| 0 | ↑↓ | Rising, then falling: the same or higher than 3 hours ago | |
| 1 | ↑→ | Rising more slowly | rising, then steady |
| 2 | ↑ | Rising steadily | |
| 3 | ⇈ | Rising faster | steady, then rising; falling, then rising, ending higher |
| 4 | → | Steady | |
| 5 | ↓↑ | Falling, then rising: the same or lower than 3 hours ago | |
| 6 | ↓→ | Falling more slowly | falling, then steady |
| 7 | ↓ | Falling steadily | |
| 8 | ⇊ | Falling faster | steady, then falling; rising, then falling, ending lower |

`showPressureDescription` names the actual curve, so a code 3 that fell and then rose reads "Falling, then rising". Hover the arrow for the code and the WMO wording.

### `pressureTrendDisplay: "chart"`

A small inline SVG graph of the readings over the window (with a dot at each one when they are hourly), a brighter dot for now, and a faint dashed line at the starting value so the net change shows. It is white on black like the rest of the mirror, sized in `em` so it scales with the text, and needs no chart library. A steady pressure draws as a flat line: the graph is never less than 2 hPa tall.

### What the interpretation says

`showPressureInterpretation` adds one short line per pattern, such as "A steady fall: the weather may turn more unsettled." The lines are deliberately cautious, and never forecast rain or storms from pressure alone: wind, humidity, the season and where you are matter as much. For a forecast, read the forecast.

### Limitations

- **Model data, not a barometer.** Open-Meteo's pressure is sea-level pressure from weather models at the nearest grid point, not a reading at your house. Small local changes are smoothed out, and the sharp jumps a squall line brings may be softened or a little late.
- **15-minute values are real only in some places.** In the continental US they come from NOAA's HRRR model and parts of Europe have their own; elsewhere Open-Meteo fills them in from hourly data, so they are no better than hourly. The tooltip on the arrow says which readings were used.
- **Hourly values** (the fallback) give only about four readings in 3 hours: a rough shape, no change within the hour, so no rapid check to speak of.
- **Analyses and forecasts mixed.** The past hours are model analyses and the "current" value is interpolated, so the newest point can shift a little when the model updates.
- **WMO-inspired, not WMO-compliant.** The WMO code is read from a barograph trace by an observer. Here it comes from the fitted curve with thresholds: the same within 0.1 hPa, a turn needs 0.3 hPa each side (0.5 hourly), a change in rate needs 0.2 hPa per hour (0.4 hourly), "steady" in a shape is under 0.1 hPa per hour. Expect the codes to match an observer's in clear cases and differ in borderline ones. Near-flat pressure can switch between →, ↑ and ↓ in advanced mode as it moves by a tenth of a hPa; that is what a station report would do too. The simple arrows don't.

The tests in `test/` check all nine patterns and the extra shapes with hourly and 15-minute readings, noise, reversals, unsteady curves (with real New York data), the US rapid rule, missing readings and other windows:

```bash
cd MMM-WeatherDeluxe && npm test
```

The pressure is a separate small request, refreshed with the weather. If it fails, the rest of the weather still shows. It is also sent with the `WEATHER_UPDATED` notification as `pressure: { now, change, trend, code, shape, description, lastHour, rapid, interval, rateStart, rateEnd, history, ... }` in hPa: `now`, `change` and `trend` are as before.

## License

MIT, like MagicMirror², which this module is built from (see LICENSE.md).
