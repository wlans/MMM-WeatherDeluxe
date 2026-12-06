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
| `animateIcons` | `false` | Animate the big icon of `type: "current"` as a little sky (see below). Forecast and hourly lists keep still icons. |
| `cloudSpeed` | `1` | How fast clouds and fog float across. `1`: a near cloud takes about 33 s to cross. `2` twice as fast, `0.5` half, `0.33` phosphor's own slower pace. |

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

Clouds are filled, with a thin lit rim, so they pass in front of the sun and moon. Things fade out at the sides of the icon instead of being cut off.

They are plain CSS, so they cost the Pi very little. If the system asks for reduced motion, the scenes stay still and the rain, snow and lightning are hidden.

## Examples

`examples/index.html` shows the module with made-up weather: every scene, the pressure line and the options as switches. To open it, serve the module folder and visit http://localhost:8766/examples/ (it loads the icon font from the web):

```bash
cd MMM-WeatherDeluxe && python3 -m http.server 8766
```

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
