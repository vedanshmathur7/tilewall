# Tilewall

A live wallpaper for **Windows, macOS and Linux**. Four themes, each one a piece of compute, and in each one the clock, weather, agenda and tasks are part of the picture:

| Theme | What you see |
|---|---|
| **GEMM** | A tiled matrix multiply, `C = A × B`, that keeps computing tile by tile like a CUDA thread block, next to an analog clock drawn in the same tiles (12 big tiles = next 12 hours of temperature). |
| **ATTENTION** | Your day as 24 hour-tokens. Four heads (temperature, rain, calendar, free time) make a causal attention map; the time is drawn as tokens; arcs show what *now* attends to: your next events, rain, sunset. |
| **DIE** | Your desk as a chip seen from above. L2$ = agenda, SENSOR = weather, REG FILE = tasks, PMU = day and air, CLK = the clock. Every second the clock edge runs down an H-tree to 64 flip-flops. |
| **DESCENT** | Your day as a training run: a wireframe loss landscape over the next 20 hours. The ball is now; events are hills on its path; the back ridge is the temperature; loss = share of today's tasks still open. |

**Two screens** (laptop + monitor): give each screen its own theme, layout and widgets. The setup page makes one link per screen.

![Tilewall](site/assets/og.png)

## Use it

1. Open the setup page (`/setup/` on the site), pick a theme, colour and city, and paste calendar/Todoist details if you like. You get **one link** (two with *2 screens*).
2. Paste that link into the wallpaper app for your computer:

| | App | Steps |
|---|---|---|
| Windows | [Lively Wallpaper](https://apps.microsoft.com/detail/9ntm2qc6qws7) (free) | **+** → paste the link → click the wallpaper. An offline package with a Customise panel is at `/downloads/tilewall-lively.zip`. |
| macOS | [Plash](https://apps.apple.com/app/id1494023538) (free, recent macOS) | Menu bar → **Add Website** → paste the link. |
| Linux | one command | `curl -fsSL https://<site>/install.sh \| bash -s -- 'YOUR-LINK' ['SCREEN-2-LINK']`. It runs live on X11; on Wayland it refreshes your wallpaper image every minute. `tilewall screens`, `tilewall link 2 'LINK'`, `tilewall stop`, `tilewall uninstall`. |

**Two screens.** Windows: add both links in Lively, set its placement to *Screen*, then use *Choose Display* to give each screen its wallpaper. macOS: Plash shows one website on one display (*Show on*); for the other display use the setup page's *download PNG*, or the community [plash-cloner](https://github.com/astout/plash-cloner). Linux: pass both links to the installer; in image mode GNOME, Cinnamon and MATE get both (one spanned picture), KDE and XFCE show link 1 for now.

## Privacy

- Settings live in the link's `#fragment`, which browsers never send to a server. There are no accounts.
- `api/ics` and `api/todoist` are stateless: they fetch what the request names (calendar hosts are allow-listed; only `api.todoist.com` for tasks), trim it and return it. Nothing is stored or logged. Secrets travel in the POST body, not the URL.
- A link that contains a calendar secret address or a Todoist token is itself a secret. Don't post it.

### Private mode: the Tilewall helper

Prefer that your calendar link and Todoist token never pass through any server but Google's / Todoist's? Install the **helper** (`helper/`, Go, standard library only, ~9 MB). It serves the same setup page and wallpaper from your own computer at `http://127.0.0.1:47811`, and fetches calendars and tasks from there; recurring events are expanded in the page itself (`wall/ical-local.js`, built from ical.js by `dev/build_ics.js`).

| | Install | Remove |
|---|---|---|
| Windows | PowerShell: `irm https://<site>/helper.ps1 \| iex` (or run `tilewall-helper-windows.exe`) | *remove helper* on its setup page |
| macOS / Linux | `curl -fsSL https://<site>/helper.sh \| bash` | `…/tilewall/tilewall-helper --uninstall` |

No admin rights: it copies itself to your user config folder and starts at login (Windows Run key, a macOS LaunchAgent, an XDG autostart entry). It only answers requests addressed to `127.0.0.1:47811` / `localhost:47811`, fetches only allow-listed calendar hosts and `api.todoist.com`, and stores nothing. With the Lively package, tick *Private mode* in Customise instead of using a `127.0.0.1` link.

Build: `helper/build.sh` (all platforms into `site/downloads/`; `./build.sh` runs it too).

## Layout

```
helper/               private-mode helper (Go): serves site/wall + site/setup on 127.0.0.1:47811
site/                 deploy this folder (Vercel: Root Directory = site)
  index.html          landing page
  setup/              link builder with live preview
  wall/               the wallpaper itself (no build step): index.html + core.js (data, loop, settings)
    themes/           gemm.js, attn.js, die.js, descent.js
  api/ics.js          iCal → next 7 days of events (ical-expander handles recurrence + time zones)
  api/todoist.js      today + overdue tasks
  install.sh, linux/  Linux installer and app (Python + WebKitGTK)
  downloads/          Lively package (built)
lively/               Lively metadata + Customise panel definition
promo/                renders the site images, the LinkedIn video and carousel
dev/server.js         local stand-in for Vercel:  node dev/server.js  → http://localhost:5177
build.sh              ./build.sh https://your-site [github-url]  bakes the URL in and builds the Lively zip
```

## Wallpaper URL parameters

`#theme=gemm|attn|die|descent&view=clock|matrix&accent=00b4ff&c24=1&city=delhi&units=f&motion=calm|still&live=0&wx=0&ag=0&tk=0&fit=fill&dim=0&bri=80&tag=…&sub=…&ics=<url>&td=<token>&tasks=a%0Ab&demo=1&snap=1`

`view` picks a companion layout (good for a second screen): GEMM clock / matrix, ATTENTION time+agenda / attention map, DIE clock block / the four macros. `ag=0`, `tk=0`, `wx=0` hide agenda, tasks, weather on that screen. `snap=1` is the still version used for image mode.

## Credits

Weather and air quality: [Open-Meteo](https://open-meteo.com). Font: [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL OFL 1.1, see `fonts-OFL.txt`).

MIT © Vedansh Mathur
