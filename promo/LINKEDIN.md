# LinkedIn launch kit

Files (in `promo/out/`):
- `tilewall-1080x1350.mp4`: the 46 s film, 4:5, with its own score. Post it as a native video.
- `tilewall-1920x1080.mp4`: the same film in 16:9, for the README, GitHub, the site or YouTube.
- `tilewall-carousel.pdf`: 8 slides. Post it as a **document** (Add a document → upload PDF, title: "My desk, rendered as compute").
- `../shots/th-*.png`: 4K stills of every theme at 10:08.

Rebuild everything: start the dev server (`node dev/server.js`), then
`python3 promo/music.py && python3 promo/render.py 1080 1350 && python3 promo/render.py 1920 1080 --dsf 1.5`
`python3 promo/gen_shots.py && python3 promo/make_carousel.py <site>`
(pass `--site <your domain>` to render.py so the end card shows the real address).

Post the video first; the carousel a week later as a follow-up ("people asked how each one works").
A real photo of your own laptop + monitor running two themes reads as more genuine than any render. Add it as a comment.

---

## Post: version A (story)

My desk, rendered as compute.

I turned my wallpaper into four live ones, each a real piece of ML / GPU machinery, drawn from my own day:

▪ GEMM: a tiled matrix multiply that actually runs, k-tile by k-tile, like a CUDA thread block. The clock's dial is the next 12 hours of weather.
▪ ATTENTION: the day as 24 tokens. Four heads (temperature, rain, calendar, free time), a causal attention map, and "now" attending to what's next.
▪ DIE: my desk as a chip. Agenda in L2$, tasks in the register file, and every second the clock edge runs down an H-tree.
▪ DESCENT: the next 20 hours as a loss landscape. I'm the ball, meetings are hills, loss is the tasks I haven't done.

It started on my Linux setup, then my brother wanted it on Windows, so now it runs everywhere:
▪ Windows (Lively), macOS (Plash), Linux (one command)
▪ laptop + monitor: a different theme on each screen
▪ Google / Outlook / iCloud calendar and Todoist, or just a typed list
▪ no account: your settings live in the link itself

Free and open source. Link in the first comment. 👇

Which one would you run? And what should theme #5 be? (I'm thinking a KV cache.)

#CUDA #MachineLearning #OpenSource #SideProject #CreativeCoding

## Post: version B (short)

I made my wallpaper do machine learning. 🟩

A matmul that runs. An attention map of my day. My desk as a chip. My to-do list as gradient descent.

Four live wallpapers, Windows / macOS / Linux, one per screen if you have two. Free, open source, 2-minute setup.
Link in the comments.

#CUDA #MachineLearning #OpenSource

## First comment (post right after publishing)

Make yours: https://SITE/setup/
Code: https://GITHUB
(Settings live in your link; nothing about your calendar is stored anywhere.)

## Notes
- Upload the mp4 natively; don't post a YouTube link. No captions needed: every line is on screen.
- Put links in the first comment, not in the post body.
- Weekday morning (9–11 am IST, or US morning for US recruiters) usually does better than a weekend night.
- Reply to every comment in the first hour.
- Music is synthesised by `promo/music.py`: no licence issues anywhere.
