"""Promo «todo en uno» (web + PC y Mac 2.1), synthesized from scratch: tense hook, warm
groove under the website, drop for PC y Mac, a bigger drop for Reacción, big end card."""
import sys, wave
import numpy as np

SR = 44100
BPM = 126
B = 60 / BPM
DUR = 39.0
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



import json
w = json.load(open("words.json")); OFF = 0.25
at = lambda i: w[i][1] + OFF
T = dict(ojo=at(0), viral=at(3), esto=at(7), link=at(12), y=at(20), encuentra=at(22), mejores=at(24), clips=at(26), subt=at(29),
         musica=at(32), efectos=at(34), tiktok=at(37), reels=at(38), shorts=at(40), yen=at(41), llego=at(45), pc=at(47), mac=at(49),
         graba=at(50), youtube=at(54), twitch=at(56), sin1=at(57), sin2=at(60), ylle=at(62), reaccion=at(64), enciende=at(65),
         se=at(73), solito=at(75), un=at(76), tuyo=at(81), en=at(82), tu=at(89), corta=at(92), entra=at(93), clipeo2=at(96))
WARM = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]      # Am F C G: friendly
WB = [33, 29, 36, 31]
DROP = [[53, 56, 60], [49, 53, 56], [56, 60, 63], [51, 55, 58]]
DB = [29, 25, 32, 27]

def groove(start, stop, CH, BS, full=True, g=1.0):
    bars = int((stop - start) / (4 * B)) + 1
    for bar in range(bars):
        t0 = start + bar * 4 * B; ch, bs = CH[bar % 4], BS[bar % 4]
        n = int(4 * B * SR); tt = np.arange(n) / SR
        if t0 < stop - 0.05:
            pad = sum(saw(note(m), n, 6) for m in ch) * 0.012 * np.minimum(1, tt / 0.2)
            add(pad[: int((stop - t0) * SR)], t0, g)
        for k in range(4):
            tb = t0 + k * B
            if tb >= stop - 0.05: break
            add(kick(0.13), tb, 0.8 * g)
            if k % 2: add(clap(), tb, 0.5 * g)
            add(hat(), tb + 0.5 * B, 0.45 * g, pan=0.3)
            if full: add(hat(), tb + 0.75 * B, 0.28 * g, pan=-0.3); add(stab(ch), tb + 0.5 * B, 0.6 * g, pan=(0.4 if k % 2 else -0.4))
        for pos, d in ((0, 0.7), (1.5, 0.4), (2, 0.9), (3.5, 0.4)):
            if t0 + pos * B < stop - 0.05: add(sub808(bs, d * 2 * B), t0 + pos * B, 0.42 * g)

# hook: slam on «¡Ojo!», tense pad + racing clock
n = int(T["esto"] * SR); tt = np.arange(n) / SR
add(sum(saw(note(m), n, 6) for m in [48, 51, 55]) * 0.02 * np.minimum(1, tt / 0.3), 0.0, 1.0)
for k in range(int(T["esto"] / (B / 2)) + 1): add(tick(900 if k % 2 else 1300), k * B / 2, 0.25)
add(riser(T["esto"] - 0.6), 0.5, 0.18)
add(impact(1.0, 1.0), T["ojo"]); add(pop(700), T["viral"], 0.6)
# website: warm groove (lighter until the clips appear)
groove(T["esto"], T["clips"], WARM, WB, full=False, g=0.85)
groove(T["clips"], T["yen"], WARM, WB, full=True)
# «¿Y en tu computadora?»: breath + riser into the drop
n = int((T["llego"] - T["yen"]) * SR); tt = np.arange(n) / SR
add(sum(saw(note(m), n, 6) for m in [57, 60, 64]) * 0.02 * np.minimum(1, tt / 0.2), T["yen"], 1.0)
add(riser(T["llego"] - T["yen"]), T["yen"], 0.3)
groove(T["llego"], T["ylle"], DROP, DB, full=True, g=1.0)
# «¡Y llegó Reacción!»: short riser, then the biggest drop
add(riser(T["reaccion"] - T["ylle"] + 0.1), T["ylle"] - 0.1, 0.35)
groove(T["reaccion"], T["entra"], DROP, DB, full=True, g=1.12)
# end card
for bar in range(2):
    t0 = T["entra"] + bar * 4 * B; ch = DROP[(2 + bar) % 4]
    n = int(4 * B * SR); tt = np.arange(n) / SR
    add(sum(saw(note(m + 12), n, 6) for m in ch) * 0.03 * np.minimum(1, tt / 0.1), t0, 1.0)
    for k in range(4):
        add(kick(), t0 + k * B, 0.9); add(hat(True), t0 + (k + .5) * B, 0.35)
        if k % 2: add(clap(), t0 + k * B, 0.6)
# effects
add(whoosh(0.5), T["esto"] - 0.25, 0.6); add(impact(0.7, 0.6), T["esto"])
for i in range(14): add(tick(2600), T["link"] + 0.04 * i, 0.25)          # typing
add(pop(800), T["y"], 0.7)
for i in range(3): add(pop(1200 + 200 * i), T["mejores"] + 0.25 * i, 0.5)   # highlights found
for key in ("clips", "subt", "musica", "tiktok", "reels", "shorts", "pc", "mac", "youtube", "twitch"): add(pop(1000), T[key], 0.55)
add(impact(0.6, 0.6), T["efectos"])
add(whoosh(0.5), T["yen"] - 0.2, 0.6)
add(impact(1.2, 1.1), T["llego"])
add(whoosh(0.35), T["graba"] - 0.15, 0.5)
for key in ("sin1", "sin2"): add(impact(0.5, 0.75), T[key])
add(impact(1.4, 1.2), T["reaccion"]); add(whoosh(0.4), T["enciende"] - 0.15, 0.5)
add(whoosh(0.35), T["se"] - 0.15, 0.5); add(pop(1400), T["solito"], 0.6)
add(whoosh(0.4), T["un"] - 0.2, 0.6); add(impact(0.6, 0.8), T["tuyo"])
add(whoosh(0.4), T["en"] - 0.1, 0.5); add(impact(0.5, 0.7), T["corta"])
add(impact(1.6, 1.1), T["entra"]); add(pop(1500), T["clipeo2"], 0.8)

fade = np.ones(N); fs = int((DUR - 1.0) * SR); fade[fs:] = np.linspace(1, 0, N - fs)
out *= fade[:, None]
out = np.tanh(out * 1.2) / np.tanh(1.2)
out /= max(1e-9, np.abs(out).max()) / 0.9
pcm = (out * 32767).astype(np.int16)
with wave.open("bed.wav", "wb") as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(pcm.tobytes())
print("ok")
