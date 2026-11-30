"""Original 30 s promo track (synthesized from scratch, no samples): 120 BPM
house-pop beat + bass + chords, whooshes on scene changes, pops on key moments."""
import sys, wave
import numpy as np

SR = 44100
DUR = 30.6
N = int(SR * DUR)
t_all = np.arange(N) / SR
out = np.zeros((N, 2))
BPM = 120
BEAT = 60 / BPM
rng = np.random.default_rng(7)


def add(sig, start, gain=1.0, pan=0.0):
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    l, r = np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)
    out[i:i + len(sig), 0] += sig * gain * l * 1.41
    out[i:i + len(sig), 1] += sig * gain * r * 1.41


def env(n, a=0.005, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def kick():
    n = int(0.45 * SR); t = np.arange(n) / SR
    f = 45 + 110 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.16)


def clap():
    n = int(0.25 * SR)
    return rng.normal(size=n) * env(n, 0.001, 0.06) * 0.6


def hat(open_=False):
    n = int((0.25 if open_ else 0.06) * SR)
    x = rng.normal(size=n); x = np.diff(np.concatenate([[0], x]))
    return x * env(n, 0.001, 0.08 if open_ else 0.015) * 0.35


def saw(freq, n):
    t = np.arange(n) / SR
    return sum(np.sin(2 * np.pi * freq * k * t) / k for k in range(1, 9))


def note(m):
    return 440 * 2 ** ((m - 69) / 12)


# progression (vi-IV-I-V in C): Am F C G  -> 2 beats... 1 bar (4 beats) each
CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
BASS = [45, 41, 36, 43]
bars = int(DUR / (4 * BEAT)) + 1
for b in range(bars):
    t0 = b * 4 * BEAT
    ch = CHORDS[b % 4]
    intro = t0 < 3.5
    # pads (sidechained feel by envelope per beat)
    for beat in range(4):
        n = int(BEAT * SR); tt = np.arange(n) / SR
        duck = 0.35 + 0.65 * np.minimum(1, tt / (BEAT * 0.6))
        pad = sum(saw(note(m), n) for m in ch) * 0.025 * duck
        pad *= np.minimum(1, tt / 0.01)
        add(pad, t0 + beat * BEAT, 1.0 if not intro else 0.8, pan=(-0.3 if beat % 2 else 0.3))
    if intro and t0 < 1.9:
        continue
    for beat in range(4):
        tb = t0 + beat * BEAT
        add(kick(), tb, 0.9)
        add(hat(), tb + BEAT / 2, 0.8, pan=0.4)
        if beat % 2 == 1:
            add(clap(), tb, 0.8, pan=-0.1)
        # bass: offbeat 8ths
        n = int(BEAT / 2 * SR)
        bs = np.sin(2 * np.pi * note(BASS[b % 4]) * np.arange(n) / SR)
        bs = np.tanh(bs * 2.5) * env(n, 0.003, 0.18) * 0.35
        add(bs, tb + BEAT / 2)
    # arpeggio pluck 16ths in the second half of each bar
    for k in range(8):
        m = ch[k % 3] + 12 + (12 if k % 4 == 3 else 0)
        n = int(0.18 * SR); tt = np.arange(n) / SR
        pl = (np.sin(2 * np.pi * note(m) * tt) + 0.3 * np.sin(4 * np.pi * note(m) * tt)) * env(n, 0.002, 0.07)
        add(pl, t0 + 2 * BEAT + k * BEAT / 4, 0.18, pan=(0.5 if k % 2 else -0.5))


def whoosh(d=0.7, up=True):
    n = int(d * SR); tt = np.arange(n) / SR
    x = rng.normal(size=n)
    # moving one-pole lowpass
    y = np.zeros(n); a0 = 0.0
    for i in range(n):
        p = tt[i] / d
        c = 0.02 + 0.5 * (p if up else 1 - p)
        a0 += c * (x[i] - a0); y[i] = a0
    shape = np.sin(np.pi * np.clip(tt / d, 0, 1)) ** 2
    return y * shape * 0.9


def pop(f=900):
    n = int(0.12 * SR); tt = np.arange(n) / SR
    fr = f * (1 + 1.5 * np.exp(-tt * 40))
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.001, 0.04) * 0.5


def impact():
    n = int(1.2 * SR); tt = np.arange(n) / SR
    f = 30 + 80 * np.exp(-tt * 9)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.5) + rng.normal(size=n) * env(n, 0.001, 0.08) * 0.4)


# riser into the first drop + impacts at the logo
add(impact(), 0.15, 0.7)
add(whoosh(1.6), 0.3, 0.35)
for i in range(4):
    add(pop(700 + i * 120), 1.4 + i * 0.28 + 0.1, 0.6)
for s in [3.6, 8.4, 13.8, 19.8, 24.6]:
    add(whoosh(0.6), s - 0.45, 0.5, pan=0.2)
add(pop(1200), 3.6 + 2.75, 0.7)          # "Crear clips" tap
for i in range(5):
    add(pop(800 + i * 150), 3.6 + 2.9 + i * 0.12 + 0.1, 0.45)
add(pop(1200), 13.8 + 2.45, 0.7)         # "Sacar 10 clips" tap
for i in range(5):
    add(pop(900 + i * 140), 13.8 + 2.7 + i * 0.15, 0.45)
for i in range(6):
    add(pop(700 + i * 110), 19.8 + 1.0 + i * 0.2, 0.4)
add(impact(), 24.6, 0.8)

# master: fade out end, soft limiter
fade = np.ones(N); fs = int(28.8 * SR); fade[fs:] = np.linspace(1, 0, N - fs)
out *= fade[:, None]
out = np.tanh(out * 1.2) / np.tanh(1.2)
out /= max(1e-9, np.abs(out).max()) / 0.85
pcm = (out * 32767).astype(np.int16)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("ok")
