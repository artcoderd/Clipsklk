"""Promo 2 track (synthesized from scratch, no samples): 128 BPM, hard hits on
every word slam, build with a riser, then an EDM/trap drop and a logo outro."""
import sys, wave
import numpy as np

SR = 44100
BPM = 128
B = 60 / BPM
DUR = 48 * B + 1.0
N = int(SR * DUR)
out = np.zeros((N, 2))
rng = np.random.default_rng(11)


def add(sig, start, gain=1.0, pan=0.0):
    i = int(start * SR)
    if i >= N or i < 0:
        return
    sig = sig[: N - i]
    l, r = np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)
    out[i:i + len(sig), 0] += sig * gain * l * 1.41
    out[i:i + len(sig), 1] += sig * gain * r * 1.41


def env(n, a=0.005, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def note(m):
    return 440 * 2 ** ((m - 69) / 12)


def kick(d=0.16):
    n = int(0.5 * SR); t = np.arange(n) / SR
    f = 42 + 140 * np.exp(-t * 30)
    return np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(n, 0.001, d)


def noise(n):
    return rng.normal(size=n)


def clap():
    n = int(0.3 * SR)
    x = noise(n) * env(n, 0.001, 0.07)
    for k in (1, 2):
        i = int(0.011 * k * SR); x[i:] += noise(n - i) * env(n - i, 0.001, 0.03) * 0.5
    return x * 0.55


def hat(open_=False):
    n = int((0.3 if open_ else 0.05) * SR)
    x = np.diff(np.concatenate([[0], noise(n)]))
    return x * env(n, 0.001, 0.1 if open_ else 0.012) * 0.3


def impact(length=1.4, gain=1.0):
    n = int(length * SR); t = np.arange(n) / SR
    f = 28 + 110 * np.exp(-t * 7)
    body = np.tanh(2 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(n, 0.001, length * 0.35)
    crack = noise(n) * env(n, 0.001, 0.05) * 0.7
    return (body + crack) * gain


def tick(f=2400):
    n = int(0.04 * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t) * env(n, 0.0005, 0.008) * 0.6


def pop(f=900):
    n = int(0.12 * SR); t = np.arange(n) / SR
    fr = f * (1 + 1.5 * np.exp(-t * 40))
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.001, 0.04) * 0.5


def whoosh(d=0.45):
    n = int(d * SR); t = np.arange(n) / SR
    x = noise(n); y = np.zeros(n); a = 0.0
    for i in range(n):
        c = 0.03 + 0.5 * (t[i] / d)
        a += c * (x[i] - a); y[i] = a
    return y * np.sin(np.pi * t / d) ** 2


def riser(d):
    n = int(d * SR); t = np.arange(n) / SR
    f = 200 * 2 ** (t / d * 3)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.25
    y = np.zeros(n); a = 0.0; x = noise(n)
    for i in range(n):
        c = 0.01 + 0.6 * (t[i] / d) ** 2
        a += c * (x[i] - a); y[i] = a
    return (s + y * 0.8) * (t / d) ** 2


def saw(freq, n, harm=10):
    t = np.arange(n) / SR
    return sum(np.sin(2 * np.pi * freq * k * t) / k for k in range(1, harm))


def sub808(m, d):
    n = int(d * SR); t = np.arange(n) / SR
    f = note(m) * (1 + 0.6 * np.exp(-t * 35))
    return np.tanh(2.2 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(n, 0.002, d * 0.6)


def stab(ms, d=0.16):
    n = int(d * SR)
    return sum(saw(note(m), n) for m in ms) * env(n, 0.002, 0.07) * 0.06


def b(x):
    return x * B


# ---- 1. slams (b0..b8)
for k in range(4):
    add(impact(0.5, 0.9), b(k)); add(clap(), b(k), 0.5)
for k in range(4):                         # "3 HORAS" clock
    add(tick(2600 if k % 2 else 2000), b(4 + k * 0.5), 0.8)
add(whoosh(0.4), b(5.6), 0.5)
add(impact(1.6, 1.2), b(6)); add(hat(True), b(6), 1.2)

# ---- 2. build (b8..b16)
for k in range(8):
    add(kick(0.1), b(8 + k), 0.55)
    for h in range(4):
        add(hat(), b(8 + k + h / 4), 0.6 if h % 2 else 0.9, pan=0.35)
for k in range(10):                        # typing the link
    add(tick(3200 + rng.integers(-400, 400)), b(8 + 0.25 * k), 0.5, pan=-0.3)
add(pop(1300), b(10.5), 0.9)               # tap
for k in range(10):                        # clips fly out
    add(pop(700 + 90 * k), b(11 + 0.12 * k), 0.45, pan=(k % 3 - 1) * 0.5)
add(riser(b(4)), b(12), 0.9)
for k in range(16):                        # snare roll speeding up
    add(clap(), b(14 + k / 8), 0.18 + 0.03 * k)

# ---- 3. drop (b16..b40)
CH = [[53, 56, 60], [49, 53, 56], [56, 60, 63], [51, 55, 58]]   # Fm Db Ab Eb
BASS = [29, 25, 32, 27]
add(impact(1.5, 1.1), b(16))
for bar in range(6):
    t0 = 16 + bar * 4
    ch, bs = CH[bar % 4], BASS[bar % 4]
    for k in range(4):
        add(kick(), b(t0 + k), 1.0)
        if k % 2:
            add(clap(), b(t0 + k), 0.9)
        add(hat(True), b(t0 + k + 0.5), 0.45, pan=0.3)
        for h in (0.25, 0.75):
            add(hat(), b(t0 + k + h), 0.6, pan=-0.3)
        add(stab(ch), b(t0 + k + 0.5), 1.0, pan=(0.4 if k % 2 else -0.4))
    for pos, d in ((0, 0.7), (1.5, 0.4), (2, 0.9), (3.5, 0.4)):
        add(sub808(bs, b(d * 2)), b(t0 + pos), 0.55)
for k in range(12):                        # subtitle words pop
    add(pop(1000 + (k % 4) * 180), b(16.5 + 0.5 * k), 0.35)
for k in range(8):                         # feature cards
    add(whoosh(0.35), b(24 + k) - 0.18, 0.55, pan=(0.5 if k % 2 else -0.5))
for k in range(3):                         # stats slam
    add(impact(0.6, 0.7), b(32 + 2 * k))
add(riser(b(2)), b(38), 0.6)

# ---- 4. logo (b40..b48)
add(impact(2.0, 1.3), b(40)); add(hat(True), b(40), 1.4)
for k in range(6):
    add(pop(800 + k * 160), b(40.5 + 0.5 * k), 0.6)
for bar in range(2):
    n = int(b(4) * SR); t = np.arange(n) / SR
    pad = sum(saw(note(m + 12), n, 6) for m in CH[2 + bar]) * 0.03 * np.minimum(1, t / 0.3)
    add(pad, b(40 + bar * 4), 1.0)
    for k in range(4):
        add(kick(0.12), b(40 + bar * 4 + k), 0.6)
add(impact(1.8, 1.0), b(46))

fade = np.ones(N); fs = int((DUR - 0.8) * SR); fade[fs:] = np.linspace(1, 0, N - fs)
out *= fade[:, None]
out = np.tanh(out * 1.3) / np.tanh(1.3)
out /= max(1e-9, np.abs(out).max()) / 0.9
pcm = (out * 32767).astype(np.int16)
with wave.open(sys.argv[1] if len(sys.argv) > 1 else "music.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("dur", DUR)
