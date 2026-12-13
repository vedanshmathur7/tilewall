# LinkedIn launch kit

Files (in `promo/out/`):
- `tilewall-linkedin.mp4`: 30 s, 1080×1350 (4:5), for a native video post.
- `tilewall-carousel.pdf`: 7 slides. Post it as a **document** (Add a document → upload PDF, title: "My desktop runs a matmul").
- `../shots/hero-1920.png`: clean full-size screenshot.

Post the video OR the carousel first; use the other a week later as a follow-up ("people asked how the matrix part works").

Add one real photo of your actual desk/monitor running it if you can. It reads as more genuine than renders.

---

## Post: version A (story)

My desktop runs a matrix multiply.

The left half of my wallpaper is a tiled GEMM: a row of A and a column of B stream into one tile of C, k-tile by k-tile, the way a CUDA thread block walks through shared memory. Then it moves to the next tile. When C is full, it wipes and starts over.

The right half is a clock drawn in the same tiles. The 12 big tiles around the dial aren't decoration: they're the next 12 hours of temperature. Dots are rain chance. Every minute a wave runs round the dial.

I built it for my own Linux setup, and then my brother wanted it on Windows. So I made it work everywhere:
▪ Windows (Lively), macOS (Plash), Linux (one command)
▪ your calendar (any iCal link) and Todoist tasks in the corners
▪ any colour, your own tagline, set up in 2 minutes with a live preview
▪ no account: your settings live in the link itself

It's free and open source. Link in the first comment. 👇

I'd love feedback, especially from GPU folks: what should the matrix show next? Tensor-core fragments? A softmax pass?

#CUDA #GPU #OpenSource #SideProject #WebDev #Linux

## Post: version B (short)

I made my wallpaper run a matmul. 🟩

Left: a tiled GEMM that actually computes, tile by tile.
Right: a clock whose dial is the next 12 hours of weather.
Corners: my calendar and tasks.

Now it runs on Windows, macOS and Linux, free and open source, with a 2-minute setup.
Link in the comments.

#CUDA #OpenSource #SideProject

## First comment (post right after publishing)

Make yours: https://SITE/setup/
Code: https://GITHUB
(Works with Google/Outlook/iCloud calendars and Todoist. Nothing is stored on a server.)

## Notes
- Upload the mp4 natively; don't post a YouTube link.
- Put links in the first comment, not in the post body.
- Weekday morning (9–11 am IST, or US morning if you want US recruiters) usually does better than a weekend night.
- Reply to every comment in the first hour.
