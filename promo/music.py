"""The film's score, synthesised from scratch (no samples, no licences): 120 bpm, A minor, 46 s.
Hits, whooshes and typing ticks are placed on the film's own timeline (film.html), so picture and sound
agree to the frame.   python3 promo/music.py  ->  promo/out/score.wav"""
import numpy as np
from pathlib import Path
from scipy.signal import butter, sosfilt, fftconvolve

SR, DUR, BPM = 48000, 46.0, 120
B = 60 / BPM                       # beat 0.5 s, bar 2 s
N = int(SR * DUR)
rng = np.random.default_rng(7)
OUT = Path(__file__).resolve().parent / 'out'; OUT.mkdir(exist_ok=True)

def buf(): return np.zeros((N, 2))
def at(t): return int(round(t * SR))
def env_exp(n, tau): return np.exp(-np.arange(n) / (tau * SR))
def bp(x, lo, hi, order=2): return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, order=2): return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, order=2): return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)
def put(bus, t, sig, gain=1.0, pan=0.0):
    i = at(t)
    if i >= N: return
    if sig.ndim == 1: sig = np.stack([sig * np.sqrt((1 - pan) / 2), sig * np.sqrt((1 + pan) / 2)], 1) * np.sqrt(2)
    j = min(N, i + len(sig)); bus[i:j] += sig[:j - i] * gain
def note(n): return 440.0 * 2 ** ((n - 69) / 12)     # midi -> Hz

# ---------- instruments ----------
def kick():
    n = at(0.42); tt = np.arange(n) / SR
    f = 46 + 110 * np.exp(-tt / 0.035); ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * env_exp(n, 0.16) + 0.25 * np.tanh(4 * np.sin(ph)) * env_exp(n, 0.05)
    s[:at(0.004)] += hp(rng.standard_normal(at(0.004)), 2000) * 0.3
    return s
def clap():
    n = at(0.25); s = bp(rng.standard_normal(n), 900, 4200) * env_exp(n, 0.06)
    for d in (0.008, 0.017): s[at(d):] += bp(rng.standard_normal(n - at(d)), 900, 4200) * env_exp(n - at(d), 0.01) * 0.6
    return s
def hat(open_=False):
    n = at(0.22 if open_ else 0.05); return hp(rng.standard_normal(n), 7000, 4) * env_exp(n, 0.06 if open_ else 0.012)
def pluck(m, dur=0.32):
    n = at(dur); tt = np.arange(n) / SR; f = note(m)
    s = sum(np.sin(2 * np.pi * f * k * tt) / k ** 1.4 for k in range(1, 7)) * env_exp(n, 0.09)
    return lp(s, 3800)
def bass(m, dur):
    n = at(dur); tt = np.arange(n) / SR; f = note(m)
    s = sum(np.sin(2 * np.pi * f * k * tt) / k for k in range(1, 9)) * 0.6 + np.sin(2 * np.pi * f / 2 * tt) * 0.5
    a = np.minimum(1, tt / 0.01) * np.minimum(1, (dur - tt) / 0.03)
    return lp(s * a, 420)
def pad(ms, dur, att=0.8, cut=1600):
    n = at(dur); tt = np.arange(n) / SR; out = np.zeros((n, 2))
    for m in ms:
        for dt, pan in ((-7, -0.7), (0, 0), (7, 0.7)):
            f = note(m) * 2 ** (dt / 1200)
            saw = 2 * ((f * tt + rng.random()) % 1) - 1
            out[:, 0] += saw * (1 - pan) / 2; out[:, 1] += saw * (1 + pan) / 2
    a = np.minimum(1, tt / att) * np.minimum(1, (dur - tt) / 0.6)
    return np.stack([lp(out[:, 0], cut), lp(out[:, 1], cut)], 1) * a[:, None] / (len(ms) * 3)
def impact(big=1.0):
    n = at(2.2); tt = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-tt / 0.08)) / SR) * env_exp(n, 0.55)
    crack = lp(rng.standard_normal(n), 5000) * env_exp(n, 0.09)
    return (boom * 0.9 + crack * 0.35) * big
def whoosh(dur=0.55):
    n = at(dur); tt = np.linspace(0, 1, n)
    x = rng.standard_normal(n); lo = bp(x, 300, 1500); hi = bp(x, 1500, 7000)
    shape = np.sin(np.pi * tt ** 1.6) ** 2
    return (lo * (1 - tt) + hi * tt) * shape
def riser(dur):
    n = at(dur); tt = np.linspace(0, 1, n)
    x = rng.standard_normal(n)
    parts = [bp(x, 200 * 2 ** (k * 0.6), 400 * 2 ** (k * 0.6)) for k in range(8)]
    idx = tt * 7; s = np.zeros(n)
    for k, p in enumerate(parts): s += p * np.clip(1 - abs(idx - k), 0, 1)
    sweep = np.sin(2 * np.pi * np.cumsum(200 + 1400 * tt ** 2) / SR) * 0.15
    return (s + sweep) * tt ** 2
def tick(f=3200):
    n = at(0.012); return np.sin(2 * np.pi * f * np.arange(n) / SR) * env_exp(n, 0.002) + hp(rng.standard_normal(n), 4000) * env_exp(n, 0.0015) * 0.5
def blip():                                         # the DIE clock edge
    n = at(0.16); tt = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1760 * tt) + 0.4 * np.sin(2 * np.pi * 2637 * tt)) * env_exp(n, 0.04)

# ---------- arrangement ----------
drums, bassb, music, fx, verb_send = buf(), buf(), buf(), buf(), buf()
CH = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])]   # Am F C G, a bar each
GROOVE = (5.0, 41.0)
cuts = [12.0, 19.0, 26.5, 33.0, 37.5, 41.0]
def in_(t, a, b): return a <= t < b

# pad under everything, chord per bar (bars start at 1.0 so the drop at 5.0 is a downbeat: 5 = 1 + 2*2)
for bar in range(-1, 23):
    t0 = 1.0 + bar * 2 * 2 * B
    if t0 >= DUR: break
    if t0 < 0: continue
    root, ch = CH[bar % 4]
    p = pad([m + 12 for m in ch] + [root], 2 * 2 * B + 0.4, att=0.6 if t0 > 4 else 1.5, cut=900 if t0 < 5 or t0 >= 41 else 1600)
    put(music, t0, p, 0.55); put(verb_send, t0, p, 0.35)
put(music, 0.0, pad([45, 57, 60, 64], 1.2, att=0.8, cut=700), 0.5)

# open: a sub drone, typing ticks, riser into the teaser
put(bassb, 0.0, bass(33, 3.0) * np.linspace(0.2, 1, at(3.0)), 0.35)
def typing(t0, text_len, cps, gain=0.10):
    for k in range(text_len): put(fx, t0 + k / cps, tick(2600 + 900 * rng.random()), gain, pan=rng.uniform(-0.3, 0.3))
typing(0.35, 10, 22); typing(1.05, 20, 26)
put(fx, 1.0, riser(2.0), 0.25)
# teaser: four hits on the beat, a riser into the drop
for k in range(4):
    put(drums, 3.0 + k * B, kick(), 0.9); put(fx, 3.0 + k * B, impact(0.55), 0.5); put(verb_send, 3.0 + k * B, impact(0.4), 0.25)
put(fx, 4.0, riser(1.0), 0.35)

# groove
for i in range(int((GROOVE[1] - GROOVE[0]) / B)):
    t = GROOVE[0] + i * B
    breakdown = in_(t, 33.0, 37.5)
    if not breakdown or i % 2 == 0: put(drums, t, kick(), 0.95)
    if i % 2 == 1 and not breakdown: put(drums, t, clap(), 0.32, pan=0.05); put(verb_send, t, clap(), 0.12)
    put(drums, t + B / 2, hat(open_=(i % 4 == 3)), 0.22, pan=0.25)
    put(drums, t + B / 4, hat(), 0.09, pan=-0.3); put(drums, t + 3 * B / 4, hat(), 0.09, pan=-0.3)
# bass: offbeat 8ths on the bar's root, sidechained by construction (rests on the beat)
for i in range(int((GROOVE[1] - GROOVE[0]) / (B / 2))):
    t = GROOVE[0] + i * B / 2
    if i % 2 == 0: continue
    root = CH[int((t - 1.0) // (4 * B)) % 4][0]
    put(bassb, t, bass(root - 24 + (12 if i % 8 == 7 else 0), B / 2 - 0.02), 0.55)
# arp: 16ths, opens up after 12 s, sparse in the breakdown
PAT = [0, 2, 1, 2, 0, 2, 1, 3]
for i in range(int((GROOVE[1] - GROOVE[0]) / (B / 4))):
    t = GROOVE[0] + i * B / 4
    if t < 12.0 and i % 2: continue
    if in_(t, 33.0, 37.5) and i % 4: continue
    root, ch = CH[int((t - 1.0) // (4 * B)) % 4]
    notes = [m + 12 for m in ch] + [ch[0] + 24]
    m = notes[PAT[i % 8]]
    pl = pluck(m); pan = 0.45 * np.sin(i * 0.7)
    put(music, t, pl, 0.16, pan); put(verb_send, t + 3 * B / 4, pl, 0.07, -pan)    # dotted-8th echo into the verb
# DIE: the clock edge, once a second, on the wallpaper's own second boundary
for s in range(20, 27): put(fx, float(s), blip(), 0.10, pan=0.2)
# DESCENT: a low sub swell under the terrain
put(bassb, 26.5, bass(33, 6.0) * np.sin(np.linspace(0, np.pi, at(6.0))), 0.25)
# transitions: whoosh into each cut, a hit on it
for c in cuts:
    put(fx, c - 0.55, whoosh(), 0.3, pan=-0.2)
    put(fx, c, impact(1.0 if c in (41.0,) else 0.6), 0.55 if c == 41.0 else 0.32); put(verb_send, c, impact(0.6), 0.25)
put(fx, 39.0, riser(2.0), 0.3)
# chapter titles type in: ticks (t0 + 0.25, 30 cps)
for t0, text in [(5.0, 'a kernel you can watch.'), (12.0, 'your day, as 24 tokens.'), (19.3, 'your desk, as a chip.'), (26.5, 'your day is a training run.'), (33.3 - 0.25, 'laptop + monitor?'), (37.75 - 0.25, 'any colour. your calendar.')]:
    typing(t0 + 0.25, len(text), 30, 0.06)
typing(41.35, 8, 16, 0.12)
# end: a last low A that rings out
put(bassb, 41.0, bass(33, 4.6) * env_exp(at(4.6), 1.6), 0.6)
put(music, 41.0, pad([57, 60, 64, 69, 45], 5.0, att=0.05, cut=2200), 0.7); put(verb_send, 41.0, pad([57, 64, 69], 5.0, att=0.05), 0.4)

# ---------- mix ----------
irn = at(2.4); ir = np.stack([rng.standard_normal(irn), rng.standard_normal(irn)], 1) * env_exp(irn, 0.55)[:, None]
ir = np.stack([lp(ir[:, 0], 6000), lp(ir[:, 1], 6000)], 1); ir /= np.sqrt((ir ** 2).sum(0)).max()
verb = np.stack([fftconvolve(verb_send[:, k], ir[:, k])[:N] for k in range(2)], 1)
# sidechain: duck music + bass under every kick in the groove
duck = np.ones(N)
for i in range(int((GROOVE[1] - GROOVE[0]) / B)):
    t = GROOVE[0] + i * B
    if in_(t, 33.0, 37.5) and i % 2: continue
    a = at(t); n = at(0.3); seg_ = 1 - 0.55 * np.exp(-np.arange(n) / (0.07 * SR))
    duck[a:a + n] = np.minimum(duck[a:a + n], seg_[:len(duck[a:a + n])])
mix = drums * 0.42 + (bassb * 0.55 + music * 2.4 + verb * 0.9) * duck[:, None] + fx * 1.5
fade = np.ones(N); fade[:at(0.3)] = np.linspace(0, 1, at(0.3)); fade[-at(1.2):] = np.linspace(1, 0, at(1.2)) ** 2
mix *= fade[:, None]
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix /= np.abs(mix).max() / 0.89
import wave
pcm = (mix * 32767).astype('<i2')
with wave.open(str(OUT / 'score.wav'), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', OUT / 'score.wav', f'{DUR}s')
