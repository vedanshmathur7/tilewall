# Tilewall

A live wallpaper for **Windows, macOS and Linux**.

- **Left:** a tiled matrix multiply, `C = A × B`, that keeps computing: a row of A and a column of B stream into one output tile, k-tile by k-tile, like a CUDA thread block.
- **Right:** an analog clock drawn in the same tiles. The 12 big tiles are the next 12 hours of temperature, the dots are rain chance; AQI and sunrise/sunset sit in the corners.
- **Corners:** your agenda (any iCal link) and tasks (Todoist or a plain list).

![Tilewall](site/assets/og.png)

## Use it

1. Open the setup page (`/setup/` on the site), pick a colour and city, and paste calendar/Todoist details if you like. You get **one link**.
2. Paste that link into the wallpaper app for your computer:

| | App | Steps |
|---|---|---|
| Windows | [Lively Wallpaper](https://apps.microsoft.com/detail/9ntm2qc6qws7) (free) | **+** → paste the link → click the wallpaper. An offline package with a Customise panel is at `/downloads/tilewall-lively.zip`. |
| macOS | [Plash](https://apps.apple.com/app/id1494023538) (free, recent macOS) | Menu bar → **Add Website** → paste the link. |
| Linux | one command | `curl -fsSL https://<site>/install.sh \| bash -s -- 'YOUR-LINK'`. It runs live on X11; on Wayland it refreshes your wallpaper image every minute. `tilewall stop`, `tilewall uninstall`. |

## Privacy

- Settings live in the link's `#fragment`, which browsers never send to a server. There are no accounts.
- `api/ics` and `api/todoist` are stateless: they fetch what the request names (calendar hosts are allow-listed; only `api.todoist.com` for tasks), trim it and return it. Nothing is stored or logged. Secrets travel in the POST body, not the URL.
- A link that contains a calendar secret address or a Todoist token is itself a secret. Don't post it.

## Layout

```
site/                 deploy this folder (Vercel: Root Directory = site)
  index.html          landing page
  setup/              link builder with live preview
  wall/               the wallpaper itself (one canvas page, no build step)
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

`#accent=00b4ff&c24=1&city=delhi&units=f&motion=calm|still&live=0&wx=0&view=clock|matrix&fit=fill&dim=0&bri=80&tag=…&sub=…&ics=<url>&td=<token>&tasks=a%0Ab&demo=1`

## Credits

Weather and air quality: [Open-Meteo](https://open-meteo.com). Font: [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL OFL 1.1, see `fonts-OFL.txt`).

MIT © Vedansh Mathur
