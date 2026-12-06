# MMM-WeatherDeluxe

A copy of MagicMirror²'s built-in `weather` module (v2.29.0) with one addition: on `type: "current"` it shows the sea-level air pressure and an arrow for how it changed over the last 3 hours.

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
| `showPressure` | `true` | Show the pressure line. |
| `pressureLat`, `pressureLon` | `null` | Where to read the pressure. `null`: `lat`/`lon`. |
| `pressureUnits` | `null` | `"hPa"`, `"inHg"` or `"mmHg"`. `null`: inHg when `tempUnits` is imperial, hPa otherwise. |
| `pressureTrendHours` | `3` | Compare with this many hours ago. |
| `pressureSteadyThreshold` | `1` | hPa: a smaller change either way counts as steady. |
| `pressureFastThreshold` | `3` | hPa: a change this big or bigger is rising or falling fast. |
| `showPressureTrendText` | `false` | Add "rising", "falling" and so on after the arrow. |
| `pressureOnly` | `false` | Show only the pressure line. |
| `animateIcons` | `false` | Gently animate the weather icons. `true`: all icons (current, forecast, hourly). `"current"`: only the big current icon. |

## Icon animations

With `animateIcons` on, the stock weather icons move a little, on slow loops:

| Weather | Motion |
|---|---|
| Sun | breathes, grows about 6% and back (6 s) |
| Clear night | glows softly (6 s) |
| Clouds | drift 2 px side to side (8 s) |
| Wind | sways a few degrees (4 s) |
| Rain, showers, sleet | bob down 2 px (3 s) |
| Snow | rocks slowly (6 s) |
| Thunder | a short double flicker every 7 s |
| Fog, haze, dust, smoke | fade in and out (6 s) |

They are plain CSS, so they cost the Pi very little. If the system asks for reduced motion, the icons stay still.

## The pressure arrow

| Arrow | Change over 3 hours | What it usually means |
|---|---|---|
| ⇈ | rising 3 hPa or more | clearing fast, often wind |
| ↑ | rising 1 to 3 hPa | fair weather on the way |
| → (dimmed) | less than 1 hPa either way | no change soon |
| ↓ | falling 1 to 3 hPa | clouds or rain on the way |
| ⇊ | falling 3 hPa or more | a storm or a big change coming |

Hover the arrow to see the exact change in hPa. The pressure is a separate small request, refreshed with the weather. If it fails, the rest of the weather still shows. The pressure is also sent with the `WEATHER_UPDATED` notification, as `pressure: { now, change, trend }` in hPa.

## License

MIT, like MagicMirror², which this module is built from (see LICENSE.md).
