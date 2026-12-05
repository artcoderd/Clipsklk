"""Builds Clipeo's built-in background songs and start sound effects.

Everything is synthesized from scratch with numpy (no samples, no third-party
music), so the files are ours to ship and use in clips.

    python ops/assets/make_audio.py        # writes api/app/assets/builtin/{music,sounds}
"""
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parents[2] / "api" / "app" / "assets" / "builtin"
rng = np.random.default_rng(11)


# ---------------------------------------------------------------- helpers
def n_(sec):
    return int(sec * SR)


def ts(n):
    return np.arange(n) / SR


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def env(n, a=0.005, d=0.2, s=0.0, hold=None):
    t = ts(n)
    e = np.minimum(1, t / max(a, 1e-4))
    dec = s + (1 - s) * np.exp(-np.maximum(0, t - a) / d)
    e = e * dec
    if hold is not None:  # release after `hold` seconds
        rel = np.clip(1 - (t - hold) / 0.08, 0, 1)
        e *= np.where(t > hold, rel, 1)
    return e


def lowpass(x, cutoff):
    """One-pole low-pass; cutoff in Hz (scalar or per-sample array)."""
    c = np.broadcast_to(np.clip(2 * np.pi * np.asarray(cutoff) / SR, 0.0005, 1), x.shape)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += c[i] * (x[i] - acc)
        y[i] = acc
    return y


def lp_fast(x, cutoff):
    """Fixed-cutoff low-pass via FFT (fast, for long signals)."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X, len(x))


def hp_fast(x, cutoff):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (cutoff / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X, len(x))


def osc(kind, freq, n, detune=0.0):
    t = ts(n)
    ph = 2 * np.pi * freq * (1 + detune) * t
    if kind == "sine":
        return np.sin(ph)
    if kind == "tri":
        return 2 / np.pi * np.arcsin(np.sin(ph))
    if kind == "square":
        return np.sign(np.sin(ph)) * 0.6
    if kind == "pulse":
        return np.where((freq * t) % 1 < 0.25, 0.6, -0.6)
    # band-limited saw
    k = max(1, min(30, int(SR / 2 / max(freq, 1))))
    return sum(np.sin(ph * i) / i for i in range(1, k + 1)) * 0.55


class Track:
    def __init__(self, seconds):
        self.n = n_(seconds)
        self.buf = np.zeros((self.n, 2))

    def add(self, sig, start, gain=1.0, pan=0.0):
        i = n_(start)
        if i >= self.n or len(sig) == 0:
            return
        sig = sig[: self.n - i] * gain
        self.buf[i:i + len(sig), 0] += sig * np.sqrt((1 - pan) / 2) * 1.414
        self.buf[i:i + len(sig), 1] += sig * np.sqrt((1 + pan) / 2) * 1.414

    def master(self, drive=1.3, peak=0.85, fade_in=0.05, fade_out=1.5, loop_xfade=False):
        x = self.buf
        if fade_in:
            k = n_(fade_in)
            x[:k] *= np.linspace(0, 1, k)[:, None]
        if fade_out:
            k = n_(fade_out)
            x[-k:] *= np.linspace(1, 0, k)[:, None]
        x = np.tanh(x * drive) / np.tanh(drive)
        x /= max(1e-9, np.abs(x).max()) / peak
        return x


# ---------------------------------------------------------------- drums
def kick(punch=110, low=45, d=0.18):
    n = n_(0.5)
    t = ts(n)
    f = low + punch * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, d)


def snare(tone=190, d=0.12):
    n = n_(0.3)
    body = np.sin(2 * np.pi * tone * ts(n)) * env(n, 0.001, 0.05)
    noise = hp_fast(rng.normal(size=n), 1500) * env(n, 0.001, d)
    return body * 0.5 + noise * 0.5


def clap():
    n = n_(0.3)
    x = hp_fast(rng.normal(size=n), 900)
    e = sum(env(n, 0.001, 0.01) * (ts(n) >= o) for o in (0, 0.01, 0.022)) + env(n, 0.03, 0.08) * 0.8
    return x * np.clip(e, 0, 1) * 0.55


def hat(open_=False, bright=7000):
    n = n_(0.3 if open_ else 0.07)
    return hp_fast(rng.normal(size=n), bright) * env(n, 0.001, 0.09 if open_ else 0.018) * 0.45


def tom(m=45, d=0.35):
    n = n_(0.8)
    t = ts(n)
    f = hz(m) * (1 + 0.6 * np.exp(-t * 18))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, d)


def boom808(m, dur, glide_from=None):
    n = n_(dur + 0.1)
    t = ts(n)
    f = np.full(n, hz(m))
    if glide_from is not None:
        f = hz(m) + (hz(glide_from) - hz(m)) * np.exp(-t * 14)
    f = f * (1 + 1.5 * np.exp(-t * 40))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR)
    return np.tanh(x * 1.8) * env(n, 0.002, dur * 0.7, hold=dur)


# ---------------------------------------------------------------- instruments
def pad(chord, dur, kind="saw", cutoff=1800, att=0.25):
    n = n_(dur)
    x = sum(osc(kind, hz(m), n, d) for m in chord for d in (-0.004, 0.004)) / (len(chord) * 2)
    x = lp_fast(x, cutoff)
    e = np.minimum(1, ts(n) / att) * np.minimum(1, (dur - ts(n)) / 0.15)
    return x * np.clip(e, 0, 1)


def pluck(m, dur=0.25, kind="saw", cutoff=3500, d=0.12):
    n = n_(dur)
    x = osc(kind, hz(m), n)
    x = lowpass(x, cutoff * np.exp(-ts(n) * 10) + 300)
    return x * env(n, 0.002, d)


def keys(chord, dur):  # soft electric-piano-ish
    n = n_(dur)
    t = ts(n)
    x = sum(np.sin(2 * np.pi * hz(m) * t + 0.8 * np.sin(2 * np.pi * hz(m) * 2 * t) * np.exp(-t * 3)) for m in chord)
    return x / len(chord) * env(n, 0.004, 0.9, s=0.0)


def bass(m, dur, kind="saw", cutoff=600):
    n = n_(dur)
    x = osc(kind, hz(m), n) + 0.5 * osc("sine", hz(m - 12), n)
    return lp_fast(x, cutoff) * env(n, 0.004, dur * 0.8, s=0.4, hold=dur * 0.9)


def lead(m, dur, kind="square", vib=0.0):
    n = n_(dur)
    t = ts(n)
    f = hz(m) * (1 + vib * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.2))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) if kind == "sine" else np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.5
    return x * env(n, 0.01, dur, s=0.7, hold=dur * 0.85)


def brass(chord, dur):
    n = n_(dur)
    x = sum(osc("saw", hz(m), n) for m in chord) / len(chord)
    cut = 400 + 2600 * np.minimum(1, ts(n) / 0.08) * np.exp(-ts(n) * 2)
    return lowpass(x, cut) * env(n, 0.02, dur, s=0.6, hold=dur * 0.85)


# ---------------------------------------------------------------- songs
def song_energia():
    bpm = 124; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
    bl = [45, 41, 36, 43]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]; sec = bar // 8
        for beat in range(4):
            tb = t0 + beat * b
            duck = pad(ch, b, cutoff=1200 + 800 * (sec % 2)) * (0.4 + 0.6 * np.minimum(1, ts(n_(b)) / (b * .6)))
            T.add(duck, tb, 0.22, pan=0.25 if beat % 2 else -0.25)
            if sec > 0 or bar >= 4:
                T.add(kick(), tb, 0.9)
                T.add(hat(), tb + b / 2, 0.6, 0.3)
                if beat % 2:
                    T.add(clap(), tb, 0.6)
                T.add(bass(bl[bar % 4], b / 2 * 0.9), tb + b / 2, 0.5)
        if sec in (1, 3):
            for k in range(16):
                T.add(pluck(ch[k % 3] + 12 + (12 if k % 4 == 3 else 0)), t0 + k * b / 4, 0.16, 0.5 if k % 2 else -0.5)
    return T.master()


def song_lofi():
    bpm = 80; b = 60 / bpm; bars = 20; sw = 0.06
    T = Track(bars * 4 * b)
    prog = [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [45, 48, 52, 55]]
    bl = [38, 43, 36, 33]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        T.add(lp_fast(keys(ch, 4 * b), 2200), t0, 0.35)
        T.add(lp_fast(keys([m + 12 for m in ch[1:]], 2 * b), 1800), t0 + 2.5 * b, 0.15, 0.3)
        T.add(bass(bl[bar % 4], 1.8 * b, kind="sine", cutoff=300), t0, 0.45)
        T.add(bass(bl[bar % 4] + 7, 0.9 * b, kind="sine", cutoff=300), t0 + 2.5 * b, 0.35)
        if bar >= 2:
            for beat in range(4):
                tb = t0 + beat * b
                if beat in (0, 2):
                    T.add(lp_fast(kick(60, 48, 0.2), 900), tb + (0.02 if beat == 2 else 0), 0.8)
                else:
                    T.add(lp_fast(snare(180, 0.1), 4000), tb, 0.45)
                T.add(lp_fast(hat(), 6000), tb + b / 2 + sw, 0.35, 0.3)
                T.add(lp_fast(hat(), 6000), tb, 0.2, -0.3)
    crackle = (rng.random(T.n) > 0.9993) * rng.normal(size=T.n) * 0.15 + rng.normal(size=T.n) * 0.004
    T.buf += lp_fast(crackle, 5000)[:, None]
    return T.master(drive=1.1, fade_in=1.0)


def song_epico():
    bpm = 90; b = 60 / bpm; bars = 24
    T = Track(bars * 4 * b)
    prog = [[50, 57, 62, 65], [46, 53, 58, 62], [41, 48, 53, 57], [48, 55, 60, 64]]
    bl = [38, 34, 29, 36]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]; big = bar >= 8
        T.add(pad(ch, 4 * b, cutoff=900 if not big else 2400, att=0.6), t0, 0.35)
        T.add(pad([m - 12 for m in ch[:2]], 4 * b, cutoff=500), t0, 0.3)
        for k in range(8):  # string ostinato
            T.add(pluck(ch[(k * 2) % 4] + 12, 0.3, cutoff=2500, d=0.2), t0 + k * b / 2, 0.14, -0.4 if k % 2 else 0.4)
        T.add(bass(bl[bar % 4], 4 * b * 0.95, cutoff=400), t0, 0.35)
        if big:
            for beat in range(4):
                tb = t0 + beat * b
                T.add(tom(36, 0.5), tb, 0.8)
                if beat in (1, 3):
                    T.add(snare(160, 0.25), tb, 0.55)
                T.add(tom(43, 0.25), tb + b * 0.75, 0.35, 0.3)
            T.add(brass([m + 12 for m in ch[1:]], 1.5 * b), t0, 0.22)
            T.add(brass([m + 12 for m in ch[1:]], 1.5 * b), t0 + 2 * b, 0.18)
        if bar % 8 == 7:  # riser into the next section
            n = n_(4 * b)
            T.add(lowpass(rng.normal(size=n), np.linspace(200, 8000, n)) * np.linspace(0, 1, n) ** 2, t0, 0.25)
    return T.master(drive=1.2)


def song_trap():
    bpm = 140; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[60, 63, 67], [56, 60, 63], [63, 67, 70], [58, 62, 65]]
    bl = [36, 32, 39, 34]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[(bar // 2) % 4]
        if bar % 2 == 0:
            T.add(pad(ch, 8 * b, kind="tri", cutoff=1600), t0, 0.22)
        for k in range(8):  # dark bell melody
            if k in (0, 3, 6):
                T.add(pluck(ch[k % 3] + 12, 0.5, kind="tri", cutoff=5000, d=0.3), t0 + k * b / 2, 0.16, 0.2)
        if bar >= 4:
            T.add(kick(90, 50, 0.25), t0, 0.8)
            T.add(kick(90, 50, 0.25), t0 + 2.5 * b, 0.6)
            T.add(clap(), t0 + 2 * b, 0.7)
            T.add(boom808(bl[(bar // 2) % 4], 1.4 * b), t0, 0.6)
            T.add(boom808(bl[(bar // 2) % 4], 1.2 * b, glide_from=bl[(bar // 2) % 4] + 7), t0 + 2.5 * b, 0.55)
            for k in range(16):
                if bar % 4 == 3 and k >= 12:  # hat roll
                    for r in range(3):
                        T.add(hat(), t0 + k * b / 4 + r * b / 12, 0.3, 0.3)
                else:
                    T.add(hat(), t0 + k * b / 4, 0.32 if k % 2 == 0 else 0.2, 0.3)
    return T.master(drive=1.4)


def song_suspenso():
    bpm = 100; b = 60 / bpm; bars = 24
    T = Track(bars * 4 * b)
    roots = [45, 45, 46, 44]
    for bar in range(bars):
        t0 = bar * 4 * b; r = roots[bar % 4]
        T.add(pad([r + 12, r + 15, r + 19], 4 * b, cutoff=700, att=1.0), t0, 0.3)
        for k in range(8):  # pulsing bass ostinato
            T.add(bass(r - 12 if k % 2 == 0 else r, b / 2 * 0.8, cutoff=500), t0 + k * b / 2, 0.4)
        for k in range(4):  # clock tick
            T.add(hp_fast(rng.normal(size=n_(0.02)), 3000) * env(n_(0.02), 0.0005, 0.004), t0 + k * b, 0.5, 0.6 if k % 2 else -0.6)
        if bar >= 8:
            T.add(lp_fast(kick(70, 42, 0.35), 1200), t0, 0.8)
            T.add(lp_fast(kick(70, 42, 0.35), 1200), t0 + 2.5 * b, 0.5)
        if bar >= 16 and bar % 2 == 0:
            T.add(lead(r + 24 + 3, 2 * b, kind="sine", vib=0.01), t0 + 2 * b, 0.12, 0.2)
    return T.master(drive=1.2)


def song_divertido():
    bpm = 118; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]
    bl = [48, 43, 45, 41]
    mel = [72, 74, 76, 79, 76, 74, 72, 67, 69, 72, 74, 72, 69, 67, 65, 67]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for k in range(8):  # bouncy offbeat chords
            if k % 2 == 1:
                T.add(pad(ch, b * 0.35, kind="square", cutoff=2500, att=0.005), t0 + k * b / 2, 0.18)
        for beat in range(4):
            tb = t0 + beat * b
            T.add(bass(bl[bar % 4] + (12 if beat % 2 else 0), b * 0.45, cutoff=900), tb, 0.45)
            if bar >= 2:
                T.add(kick(100, 50, 0.15), tb, 0.75)
                T.add(hat(), tb + b / 2, 0.4, 0.3)
                if beat % 2:
                    T.add(clap(), tb, 0.55)
        if bar >= 8 and (bar // 4) % 2 == 0:
            for k in range(4):
                m = mel[(bar % 4) * 4 + k]
                T.add(lead(m, b * 0.9, kind="sine", vib=0.006), t0 + k * b, 0.17, -0.2)
    return T.master()


def song_gaming():
    bpm = 128; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]
    bl = [45, 41, 43, 40]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for k in range(16):  # chiptune arpeggio
            m = ch[k % 3] + 12 + (12 if (k // 3) % 2 else 0)
            n = n_(b / 4)
            T.add(osc("pulse", hz(m), n) * env(n, 0.001, 0.08, s=0.3), t0 + k * b / 4, 0.12, 0.3)
        for k in range(8):
            n = n_(b / 2 * 0.8)
            T.add(osc("tri", hz(bl[bar % 4] + (12 if k % 2 else 0)), n) * env(n, 0.001, 0.2, s=0.5), t0 + k * b / 2, 0.45)
        if bar >= 4:
            for beat in range(4):
                tb = t0 + beat * b
                T.add(kick(140, 55, 0.12), tb, 0.8)
                if beat % 2:
                    T.add(snare(220, 0.08), tb, 0.45)
                T.add(hat(bright=9000), tb + b / 2, 0.3)
        if bar >= 16 and bar % 2 == 0:
            for k, m in enumerate([76, 79, 81, 79, 76, 74, 72, 74]):
                T.add(lead(m, b / 2 * 0.9), t0 + k * b / 2, 0.08, -0.3)
    return T.master(drive=1.3)


# ---------------------------------------------------------------- more songs
def _drums(T, t0, b, pattern, kick_args=(110, 45, 0.18), snare_fn=None, hats=8, hat_gain=0.35, swing=0.0):
    """pattern: 16 steps, K=kick S=snare C=clap ."""
    for k, ch in enumerate(pattern):
        t = t0 + k * b / 4 + (swing if k % 2 else 0)
        if ch == "K":
            T.add(kick(*kick_args), t, 0.85)
        elif ch == "S":
            T.add(snare_fn() if snare_fn else snare(), t, 0.55)
        elif ch == "C":
            T.add(clap(), t, 0.6)
    if hats:
        step = 16 // hats
        for k in range(0, 16, step):
            T.add(hat(), t0 + k * b / 4 + (swing if (k // step) % 2 else 0), hat_gain, 0.3)


def song_hiphop():
    bpm = 90; b = 60 / bpm; bars = 24
    T = Track(bars * 4 * b)
    prog = [[50, 53, 57, 60], [48, 52, 55, 58], [46, 50, 53, 57], [45, 48, 52, 55]]
    bl = [38, 36, 34, 33]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        T.add(lp_fast(keys(ch, 4 * b), 2600), t0, 0.32)
        T.add(bass(bl[bar % 4], 1.4 * b, kind="sine", cutoff=350), t0, 0.5)
        T.add(bass(bl[bar % 4], 0.9 * b, kind="sine", cutoff=350), t0 + 2.5 * b, 0.4)
        if bar >= 2:
            _drums(T, t0, b, "K...S..K.KK.S...", snare_fn=lambda: snare(200, 0.14), hats=8, swing=0.03)
    return T.master(drive=1.3)


def song_reggaeton():
    bpm = 95; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
    bl = [45, 41, 36, 43]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for beat in range(4):
            tb = t0 + beat * b
            if bar >= 2:
                T.add(kick(100, 48, 0.16), tb, 0.85)
                T.add(snare(230, 0.08), tb + 0.75 * b, 0.5)          # dembow: 3-3-2
                if beat % 2:
                    T.add(snare(230, 0.08), tb + 0.0, 0.45)
                T.add(hat(), tb + b / 2, 0.3, 0.3)
            T.add(bass(bl[bar % 4], b * 0.7, kind="sine", cutoff=300), tb, 0.45)
        for k in (0, 3, 6):
            T.add(pluck(ch[k % 3] + 12, 0.3, kind="saw", cutoff=4000, d=0.15), t0 + k * b / 2, 0.15, 0.3)
        T.add(pad(ch, 4 * b, cutoff=1500), t0, 0.12)
    return T.master(drive=1.35)


def song_edm():
    bpm = 128; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        drop = (bar // 8) % 2 == 1
        if drop:
            for beat in range(4):
                tb = t0 + beat * b
                T.add(kick(130, 46, 0.2), tb, 0.95)
                T.add(hat(open_=True), tb + b / 2, 0.35, 0.3)
                if beat % 2:
                    T.add(clap(), tb, 0.6)
                n = n_(b / 2)
                T.add(lp_fast(osc("saw", hz(ch[0] - 12), n), 900) * env(n, 0.003, 0.2), tb + b / 2, 0.4)
            for k in range(8):
                T.add(pad([m + 12 for m in ch], b / 2 * 0.9, kind="saw", cutoff=5000, att=0.005), t0 + k * b / 2, 0.16)
        else:
            T.add(pad(ch, 4 * b, cutoff=900 + 300 * (bar % 8), att=0.4), t0, 0.3)
            for k in range(16 if bar % 8 >= 6 else 4):           # snare build-up before the drop
                T.add(snare(240, 0.06), t0 + k * b / (4 if bar % 8 >= 6 else 1), 0.25 + 0.03 * (bar % 8))
        if bar % 8 == 7:
            n = n_(4 * b)
            T.add(lowpass(rng.normal(size=n), np.linspace(300, 9000, n)) * np.linspace(0, 1, n) ** 2, t0, 0.3)
    return T.master(drive=1.4)


def song_deephouse():
    bpm = 120; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[50, 53, 57, 60], [48, 52, 55, 59], [46, 50, 53, 57], [45, 48, 52, 55]]
    bl = [38, 36, 34, 33]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for k in (1, 3, 6):
            T.add(lp_fast(keys(ch, 0.5 * b), 1800), t0 + k * b / 2, 0.25, 0.2)
        for beat in range(4):
            tb = t0 + beat * b
            if bar >= 2:
                T.add(kick(80, 48, 0.2), tb, 0.8)
                T.add(hat(open_=True, bright=6000), tb + b / 2, 0.25, 0.3)
                if beat % 2:
                    T.add(clap(), tb, 0.35)
            T.add(bass(bl[bar % 4] + (7 if beat == 3 else 0), b * 0.45, kind="sine", cutoff=400), tb + b / 2, 0.45)
    return T.master(drive=1.2)


def song_cinematico():
    bpm = 70; b = 60 / bpm; bars = 16
    T = Track(bars * 4 * b)
    prog = [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        T.add(pad(ch, 4 * b, cutoff=1200 + 120 * bar, att=1.2), t0, 0.35)
        for k in range(8):   # piano arpeggio
            m = ch[(k % 4) + 1] + 12
            n = n_(1.2)
            T.add(np.sin(2 * np.pi * hz(m) * ts(n)) * env(n, 0.003, 0.6), t0 + k * b / 2, 0.14, -0.3 if k % 2 else 0.3)
        if bar >= 8:
            T.add(tom(33, 0.8), t0, 0.7)
            T.add(tom(33, 0.8), t0 + 2.5 * b, 0.4)
    return T.master(drive=1.1, fade_in=1.5)


def song_acustico():
    bpm = 100; b = 60 / bpm; bars = 24
    T = Track(bars * 4 * b)
    prog = [[48, 55, 60, 64, 67], [43, 50, 55, 59, 62], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60]]
    pattern = [0, 2, 1, 3, 2, 4, 3, 2]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for k, i in enumerate(pattern):  # finger-picked "guitar" (karplus-strong-ish)
            m = ch[i]; n = n_(1.0)
            x = osc("saw", hz(m), n)
            x = lowpass(x, 3500 * np.exp(-ts(n) * 6) + 400) * env(n, 0.002, 0.35)
            T.add(x, t0 + k * b / 2, 0.2, -0.3 + 0.1 * i)
        if bar >= 4:
            T.add(lp_fast(kick(60, 55, 0.12), 1500), t0, 0.5)
            T.add(lp_fast(kick(60, 55, 0.12), 1500), t0 + 2 * b, 0.5)
            T.add(lp_fast(snare(200, 0.08), 5000), t0 + b, 0.3)
            T.add(lp_fast(snare(200, 0.08), 5000), t0 + 3 * b, 0.3)
            for k in range(8):
                T.add(lp_fast(hat(), 8000), t0 + k * b / 2, 0.18, 0.4)
    return T.master(drive=1.1)


def song_funk():
    bpm = 110; b = 60 / bpm; bars = 24
    T = Track(bars * 4 * b)
    riff = [40, 40, 52, 40, 43, 40, 50, 52, 40, 40, 52, 43, 45, 43, 40, 38]
    for bar in range(bars):
        t0 = bar * 4 * b
        for k, m in enumerate(riff):
            if k in (1, 5, 9, 14):
                continue
            n = n_(b / 4 * 0.9)
            x = lowpass(osc("saw", hz(m), n), 2500 * np.exp(-ts(n) * 18) + 300) * env(n, 0.002, 0.12)
            T.add(x, t0 + k * b / 4, 0.45)
        for k in (2, 6, 10, 14):   # muted guitar chops
            T.add(hp_fast(pad([64, 67, 71], b / 8, kind="square", cutoff=4000, att=0.002), 800), t0 + k * b / 4, 0.18, 0.4)
        if bar >= 2:
            _drums(T, t0, b, "K.....K.S..K..S.", snare_fn=lambda: snare(210, 0.1), hats=16, hat_gain=0.22)
    return T.master(drive=1.3)


def song_synthwave():
    bpm = 100; b = 60 / bpm; bars = 24
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]
    bl = [45, 41, 43, 40]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        T.add(pad(ch, 4 * b, kind="saw", cutoff=2200, att=0.3), t0, 0.22)
        for k in range(16):
            n = n_(b / 4 * 0.9)
            T.add(lp_fast(osc("saw", hz(bl[bar % 4] + (12 if k % 2 else 0)), n), 900) * env(n, 0.002, 0.1), t0 + k * b / 4, 0.3)
        if bar >= 4:
            for beat in range(4):
                tb = t0 + beat * b
                T.add(kick(100, 45, 0.18), tb, 0.8)
                if beat % 2:
                    T.add(snare(180, 0.3), tb, 0.55)   # big gated-style snare
        if bar >= 8 and bar % 2 == 0:
            for k, m in enumerate([76, 74, 72, 69]):
                T.add(lead(m, b * 0.9, kind="square", vib=0.008), t0 + k * b, 0.07, -0.3)
    return T.master(drive=1.3)


def song_drill():
    bpm = 142; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[60, 63, 67], [58, 62, 65], [56, 60, 63], [55, 59, 62]]
    bl = [36, 34, 32, 31]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[(bar // 2) % 4]
        if bar % 2 == 0:
            for k, m in enumerate([ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12]):
                T.add(pluck(m, 0.6, kind="tri", cutoff=3000, d=0.4), t0 + k * 2 * b, 0.18)
        if bar >= 4:
            T.add(kick(80, 50, 0.2), t0, 0.7)
            T.add(snare(190, 0.12), t0 + 1.5 * b, 0.6)    # drill: snares off the beat
            T.add(snare(190, 0.12), t0 + 3.5 * b, 0.6)
            T.add(boom808(bl[(bar // 2) % 4], 1.2 * b, glide_from=bl[(bar // 2) % 4] - 5), t0, 0.6)
            T.add(boom808(bl[(bar // 2) % 4] + 3, 0.8 * b, glide_from=bl[(bar // 2) % 4]), t0 + 2.75 * b, 0.5)
            for k in range(12):   # triplet hats
                T.add(hat(), t0 + k * b / 3, 0.25 if k % 3 else 0.35, 0.3)
    return T.master(drive=1.4)


def song_piano():
    bpm = 72; b = 60 / bpm; bars = 16
    T = Track(bars * 4 * b)
    prog = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]]
    mel = [76, 74, 72, 74, 72, 71, 69, 71]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for k, m in enumerate(ch):
            n = n_(3.0)
            x = sum(np.sin(2 * np.pi * hz(m) * r * ts(n)) * np.exp(-ts(n) * (1.5 + i)) / (i + 1) for i, r in enumerate([1, 2, 3]))
            T.add(x * env(n, 0.004, 2.5), t0 + k * 0.08, 0.15, -0.2)
        if bar >= 4:
            for k in range(2):
                m = mel[(bar * 2 + k) % len(mel)]
                n = n_(2.0)
                x = np.sin(2 * np.pi * hz(m) * ts(n)) * np.exp(-ts(n) * 1.2)
                T.add(x * env(n, 0.004, 1.5), t0 + k * 2 * b, 0.2, 0.2)
        if bar >= 8:
            T.add(pad([m + 12 for m in ch[1:]], 4 * b, kind="saw", cutoff=900, att=1.0), t0, 0.1)
    return T.master(drive=1.05, fade_in=1.0)


# ---------------------------------------------------------------- latin & moods
def _guira(T, t0, b, gain=0.18):
    for k in range(8):
        n = n_(0.05)
        T.add(hp_fast(rng.normal(size=n), 6000) * env(n, 0.001, 0.02), t0 + k * b / 2, gain * (1.4 if k % 2 == 0 else 1), 0.4)


def song_dembow():
    bpm = 118; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for beat in range(4):
            tb = t0 + beat * b
            T.add(kick(110, 50, 0.14), tb, 0.85)
            T.add(snare(240, 0.07), tb + 0.75 * b, 0.55)
            T.add(snare(240, 0.07), tb + 0.5 * b, 0.25 if beat % 2 else 0.0)
            T.add(boom808(ch[0] - 24, b * 0.6), tb, 0.35)
        if bar >= 4:
            for k in range(8):
                if k in (0, 3, 5):
                    T.add(pluck(ch[k % 3] + 12, 0.2, kind="square", cutoff=3500, d=0.1), t0 + k * b / 2, 0.12, -0.3)
        _guira(T, t0, b, 0.12)
    return T.master(drive=1.45)


def song_bachata():
    bpm = 128; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[52, 55, 59], [57, 60, 64], [50, 54, 57], [55, 59, 62]]   # Em Am D G
    arp = [0, 1, 2, 1, 2, 1, 0, 1]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for k, i in enumerate(arp):           # requinto (lead guitar) arpeggios
            m = ch[i] + 12; n = n_(0.5)
            x = lowpass(osc("saw", hz(m), n), 4500 * np.exp(-ts(n) * 8) + 600) * env(n, 0.002, 0.25)
            T.add(x, t0 + k * b / 2, 0.16, 0.35)
        for beat in range(4):                 # bass on 1, 3 and the "and" of 4
            if beat in (0, 2):
                T.add(bass(ch[0] - 12, b * 0.8, kind="sine", cutoff=400), t0 + beat * b, 0.4)
        T.add(bass(ch[0] - 5, b * 0.4, kind="sine", cutoff=400), t0 + 3.5 * b, 0.35)
        for k in range(8):                    # bongó
            T.add(tom(62 if k % 2 else 67, 0.08), t0 + k * b / 2, 0.18 if k % 2 else 0.25, -0.2)
        _guira(T, t0, b, 0.1)
    return T.master(drive=1.2)


def song_merengue():
    bpm = 150; b = 60 / bpm; bars = 40
    T = Track(bars * 4 * b)
    prog = [[60, 64, 67], [55, 59, 62], [60, 64, 67], [55, 59, 65]]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for beat in range(4):
            tb = t0 + beat * b
            T.add(tom(48 if beat % 2 else 43, 0.12), tb, 0.6)                # tambora
            T.add(tom(55, 0.06), tb + 0.75 * b, 0.35)
            T.add(bass(ch[0] - 12 + (7 if beat % 2 else 0), b * 0.5, kind="sine", cutoff=500), tb, 0.4)
            for r in range(4):                                                # güira
                n = n_(0.04)
                T.add(hp_fast(rng.normal(size=n), 6000) * env(n, 0.001, 0.015), tb + r * b / 4, 0.12 if r else 0.2, 0.4)
        for k in range(8):                     # accordion-like stabs
            if k % 2:
                T.add(pad([m + 12 for m in ch], b * 0.4, kind="square", cutoff=3000, att=0.005), t0 + k * b / 2, 0.12, -0.3)
    return T.master(drive=1.3)


def song_salsa():
    bpm = 180; b = 60 / bpm; bars = 40
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [62, 65, 69], [64, 68, 71], [57, 60, 64]]   # Am Dm E Am
    montuno = [0, 2, 1, 2, 0, 2, 1, 2]
    clave = [0, 3, 6, 10, 12]        # 3-2 son clave in 8ths over 2 bars
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for k, i in enumerate(montuno):        # piano montuno
            n = n_(0.25); m = ch[i] + 12
            x = np.sin(2 * np.pi * hz(m) * ts(n)) + 0.4 * np.sin(2 * np.pi * hz(m + 12) * ts(n))
            T.add(x * env(n, 0.002, 0.12), t0 + k * b / 2 + (b / 4 if k % 2 else 0), 0.14, 0.3)
        T.add(bass(ch[0] - 12, b * 1.2, kind="sine", cutoff=400), t0 + 1.5 * b, 0.4)      # anticipated bass (tumbao)
        T.add(bass(ch[2] - 24, b * 1.2, kind="sine", cutoff=400), t0 + 3 * b, 0.35)
        for c in clave:
            tt = c - (bar % 2) * 8
            if 0 <= tt < 8:
                n = n_(0.05)
                T.add(np.sin(2 * np.pi * 2500 * ts(n)) * env(n, 0.001, 0.02), t0 + tt * b / 2, 0.3, -0.4)
        for k in range(8):                     # congas
            T.add(tom(60 if k in (6, 7) else 64, 0.08), t0 + k * b / 2, 0.2 if k in (6, 7) else 0.1, 0.2)
    return T.master(drive=1.2)


def song_cumbia():
    bpm = 95; b = 60 / bpm; bars = 32
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [52, 56, 59], [57, 60, 64], [55, 59, 62]]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        for beat in range(4):
            tb = t0 + beat * b
            T.add(bass(ch[0] - 12 + (7 if beat % 2 else 0), b * 0.5, kind="sine", cutoff=450), tb, 0.45)
            if beat % 2:
                T.add(snare(220, 0.06), tb, 0.3)
            for r in range(2):                 # guacharaca
                n = n_(0.08)
                T.add(hp_fast(rng.normal(size=n), 5000) * env(n, 0.005, 0.04), tb + r * b / 2, 0.15, 0.4)
            T.add(pad([m + 12 for m in ch], b * 0.35, kind="square", cutoff=2500, att=0.005), tb + b / 2, 0.1, -0.3)
        if bar >= 4 and bar % 2 == 0:          # accordion melody
            for k, m in enumerate([ch[2] + 12, ch[1] + 12, ch[0] + 12, ch[1] + 12]):
                T.add(lead(m, b * 0.9, kind="square", vib=0.01), t0 + k * b, 0.06, 0.2)
    return T.master(drive=1.25)


def song_traplatino():
    bpm = 75; b = 60 / bpm; bars = 20
    T = Track(bars * 4 * b)
    prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [52, 56, 59]]
    bl = [33, 29, 36, 28]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        T.add(pad(ch, 4 * b, kind="tri", cutoff=1800, att=0.3), t0, 0.2)
        for k, m in enumerate([ch[0] + 24, ch[2] + 12, ch[1] + 12]):
            T.add(pluck(m, 0.8, kind="tri", cutoff=4000, d=0.4), t0 + k * 1.3 * b, 0.14, 0.3)
        if bar >= 2:
            T.add(boom808(bl[bar % 4], 1.8 * b), t0, 0.6)
            T.add(boom808(bl[bar % 4], 1.0 * b, glide_from=bl[bar % 4] + 5), t0 + 2.5 * b, 0.5)
            T.add(kick(90, 48, 0.22), t0, 0.6)
            T.add(clap(), t0 + 2 * b, 0.6)
            for k in range(16):
                T.add(hat(), t0 + k * b / 4, 0.28 if k % 4 == 0 else 0.16, 0.3)
            if bar % 2:
                for r in range(6):
                    T.add(hat(), t0 + 3 * b + r * b / 6, 0.22, 0.3)
    return T.master(drive=1.4)


def song_triste():
    bpm = 66; b = 60 / bpm; bars = 14
    T = Track(bars * 4 * b)
    prog = [[45, 57, 60, 64], [41, 57, 60, 65], [36, 55, 60, 64], [43, 55, 59, 62]]
    mel = [69, 67, 65, 64, 65, 64, 62, 60]
    for bar in range(bars):
        t0 = bar * 4 * b; ch = prog[bar % 4]
        T.add(pad([m + 12 for m in ch[1:]], 4 * b, kind="saw", cutoff=700, att=1.5), t0, 0.16)
        for k in range(4):
            n = n_(2.0)
            m = ch[k]
            x = np.sin(2 * np.pi * hz(m) * ts(n)) * np.exp(-ts(n) * 1.4)
            T.add(x, t0 + k * b, 0.16, -0.2)
        if bar >= 2:
            m = mel[bar % len(mel)] + 12
            n = n_(3.0)
            T.add(np.sin(2 * np.pi * hz(m) * ts(n)) * env(n, 0.01, 2.2), t0 + b, 0.13, 0.25)
    return T.master(drive=1.05, fade_in=1.5)


def song_tension():
    bpm = 120; b = 60 / bpm; bars = 24
    T = Track(bars * 4 * b)
    for bar in range(bars):
        t0 = bar * 4 * b
        for k in range(16):                    # pulsing string ostinato
            n = n_(b / 4 * 0.9)
            m = 45 + (1 if (k // 4) % 2 and bar % 4 == 3 else 0)
            T.add(lp_fast(osc("saw", hz(m), n), 1400) * env(n, 0.002, 0.08), t0 + k * b / 4, 0.3)
        T.add(pad([57, 58, 64], 4 * b, kind="saw", cutoff=500 + 40 * bar, att=1.0), t0, 0.14)
        if bar >= 8:
            T.add(tom(31, 0.7), t0, 0.8)
            T.add(tom(31, 0.7), t0 + 2.5 * b, 0.5)
        if bar % 4 == 3:
            n = n_(4 * b)
            T.add(lowpass(rng.normal(size=n), np.linspace(200, 6000, n)) * np.linspace(0, 1, n) ** 2, t0, 0.18)
    return T.master(drive=1.25)


SONGS = {
    "energia": ("Energía", song_energia),
    "lofi": ("Lo-fi relajado", song_lofi),
    "epico": ("Épico", song_epico),
    "trap": ("Trap", song_trap),
    "suspenso": ("Suspenso", song_suspenso),
    "divertido": ("Divertido", song_divertido),
    "gaming": ("Gaming", song_gaming),
    "hiphop": ("Hip hop", song_hiphop),
    "reggaeton": ("Reggaetón", song_reggaeton),
    "edm": ("EDM fiesta", song_edm),
    "deephouse": ("Deep house", song_deephouse),
    "cinematico": ("Cinemático", song_cinematico),
    "acustico": ("Acústico feliz", song_acustico),
    "funk": ("Funk", song_funk),
    "synthwave": ("Retro 80s", song_synthwave),
    "drill": ("Drill", song_drill),
    "piano": ("Piano emotivo", song_piano),
    "dembow": ("Dembow", song_dembow),
    "bachata": ("Bachata", song_bachata),
    "merengue": ("Merengue", song_merengue),
    "salsa": ("Salsa", song_salsa),
    "cumbia": ("Cumbia", song_cumbia),
    "traplatino": ("Trap latino", song_traplatino),
    "triste": ("Triste", song_triste),
    "tension": ("Tensión", song_tension),
}


# ---------------------------------------------------------------- sound effects
def sfx(seconds):
    return Track(seconds)


def fx_impacto():
    T = sfx(2.2)
    n = n_(2.2); t = ts(n)
    f = 28 + 90 * np.exp(-t * 7)
    T.add(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.7), 0, 1.0)
    T.add(lp_fast(rng.normal(size=n), 2500) * env(n, 0.001, 0.12), 0, 0.6)
    T.add(lp_fast(rng.normal(size=n), 700) * env(n, 0.05, 0.9), 0, 0.25)
    return T.master(drive=2.0, fade_in=0, fade_out=0.3)


def fx_boom():
    T = sfx(3.0)
    n = n_(3.0); t = ts(n)
    f = 40 + 60 * np.exp(-t * 4)
    T.add(np.tanh(2.5 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(n, 0.001, 1.1), 0, 0.9)
    T.add(lowpass(rng.normal(size=n), 3000 * np.exp(-t * 3) + 100) * env(n, 0.001, 0.8), 0, 0.7)
    return T.master(drive=1.8, fade_in=0, fade_out=0.5)


def fx_whoosh():
    T = sfx(1.0)
    n = n_(1.0); t = ts(n)
    cut = 300 + 5000 * np.sin(np.pi * t / 1.0) ** 2
    x = lowpass(rng.normal(size=n), cut) * np.sin(np.pi * t / 1.0) ** 2
    T.buf[:, 0] += x * np.clip(1.4 - t * 1.2, 0, 1)
    T.buf[:, 1] += x * np.clip(0.2 + t * 1.2, 0, 1)
    return T.master(drive=1.2, fade_in=0, fade_out=0.05)


def fx_riser():
    T = sfx(2.5)
    n = n_(2.5); t = ts(n)
    x = lowpass(rng.normal(size=n), 200 + 9000 * (t / 2.5) ** 2) * (t / 2.5) ** 2
    f = 200 * 2 ** (t * 1.6)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / 2.5) ** 2
    T.add(x * 0.8 + tone * 0.3, 0, 1)
    T.add(kick(120, 40, 0.5), 2.35, 0.9)
    return T.master(drive=1.4, fade_in=0, fade_out=0.1)


def fx_golpe_bajo():
    T = sfx(1.6)
    T.add(boom808(31, 1.2), 0, 1)
    T.add(kick(160, 45, 0.3), 0, 0.7)
    return T.master(drive=2.2, fade_in=0, fade_out=0.2)


def fx_glitch():
    T = sfx(0.9)
    for i in range(14):
        n = n_(rng.uniform(0.02, 0.06))
        kind = ["square", "saw", "pulse"][i % 3]
        T.add(osc(kind, rng.uniform(80, 2000), n) * env(n, 0.001, 0.03), i * 0.055, 0.6, rng.uniform(-0.8, 0.8))
    T.add(hp_fast(rng.normal(size=n_(0.8)), 2000) * env(n_(0.8), 0.001, 0.05), 0, 0.4)
    return T.master(drive=1.5, fade_in=0, fade_out=0.05)


def fx_ding():
    T = sfx(2.0)
    n = n_(2.0); t = ts(n)
    x = sum(np.sin(2 * np.pi * hz(88) * r * t) * np.exp(-t * (2 + i * 2)) / (i + 1)
            for i, r in enumerate([1, 2.76, 5.4, 8.9]))
    T.add(x, 0, 0.9)
    return T.master(drive=1.1, fade_in=0, fade_out=0.3)


def fx_trueno():
    T = sfx(3.5)
    n = n_(3.5); t = ts(n)
    crack = hp_fast(rng.normal(size=n), 1200) * env(n, 0.001, 0.08)
    rumble = lp_fast(rng.normal(size=n), 250) * (env(n, 0.05, 1.4) * (1 + 0.5 * np.sin(2 * np.pi * 3 * t)))
    T.add(crack * 0.8 + rumble * 4, 0, 1)
    return T.master(drive=1.6, fade_in=0, fade_out=0.8)


def fx_explosion():
    T = sfx(3.0)
    n = n_(3.0); t = ts(n)
    x = lowpass(rng.normal(size=n), 5000 * np.exp(-t * 2.5) + 80) * env(n, 0.001, 0.9)
    T.add(x * 1.5, 0, 1)
    T.add(kick(80, 30, 0.8), 0, 1)
    return T.master(drive=2.4, fade_in=0, fade_out=0.6)


def fx_suspenso():
    T = sfx(2.5)
    n = n_(2.5)
    T.add(pad([45, 46, 52], 2.5, cutoff=600, att=0.05) * np.exp(-ts(n) * 0.8), 0, 1)
    T.add(tom(33, 1.0), 0, 0.9)
    return T.master(drive=1.4, fade_in=0, fade_out=0.6)


def fx_victoria():
    T = sfx(2.2)
    for i, ch in enumerate([[60, 64, 67], [65, 69, 72], [67, 71, 74]]):
        T.add(brass(ch, 0.28 if i < 2 else 1.4), i * 0.2, 0.9)
    T.add(fx_ding_tail(), 0.4, 0.3)
    return T.master(drive=1.3, fade_in=0, fade_out=0.4)


def fx_ding_tail():
    n = n_(1.5)
    return np.sin(2 * np.pi * hz(96) * ts(n)) * np.exp(-ts(n) * 3)


def fx_record_scratch():
    T = sfx(0.8)
    n = n_(0.6); t = ts(n)
    speed = np.sin(np.pi * t / 0.6) * np.where(t < 0.3, 1, -1)
    ph = np.cumsum(300 + 900 * np.abs(speed)) / SR
    x = lowpass(rng.normal(size=n), 800 + 3000 * np.abs(speed)) * (0.5 + 0.5 * np.sin(2 * np.pi * ph))
    T.add(x, 0, 1)
    return T.master(drive=1.5, fade_in=0, fade_out=0.05)


def fx_pop():
    T = sfx(0.4)
    n = n_(0.25); t = ts(n)
    f = 400 + 1400 * np.exp(-t * 30)
    T.add(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.05), 0, 1)
    return T.master(drive=1.2, fade_in=0, fade_out=0.05)


def fx_aplausos():
    T = sfx(3.0)
    for _ in range(140):
        t = rng.uniform(0, 2.4) * (1 if rng.random() > 0.3 else 0.5)
        T.add(clap(), t, rng.uniform(0.2, 0.5), rng.uniform(-0.8, 0.8))
    T.buf *= np.minimum(1, (3.0 - ts(T.n)) / 0.8)[:, None]
    return T.master(drive=1.2, fade_in=0.15, fade_out=0.3)


def fx_redoble():
    T = sfx(2.6)
    k, t = 0, 0.0
    while t < 2.0:
        T.add(snare(190, 0.06), t, 0.25 + 0.3 * t / 2.0, 0.2 if k % 2 else -0.2)
        t += 0.045; k += 1
    T.add(snare(170, 0.4), 2.05, 0.9)
    T.add(kick(120, 45, 0.4), 2.05, 0.8)
    return T.master(drive=1.3, fade_in=0, fade_out=0.3)


def fx_bocina():
    T = sfx(1.6)
    for start, dur in ((0, 0.35), (0.42, 0.35), (0.84, 0.7)):
        n = n_(dur)
        x = sum(osc("saw", f, n) for f in (233, 277, 349, 466)) / 4
        T.add(lp_fast(x, 3000) * env(n, 0.01, dur, s=0.9, hold=dur * 0.9), start, 0.8)
    return T.master(drive=1.8, fade_in=0, fade_out=0.1)


def fx_cash():
    T = sfx(1.6)
    T.add(hp_fast(rng.normal(size=n_(0.08)), 3000) * env(n_(0.08), 0.001, 0.02), 0, 0.6)
    for i, f in enumerate((2093, 2637, 3136)):
        n = n_(1.2)
        T.add(np.sin(2 * np.pi * f * ts(n)) * np.exp(-ts(n) * 4), 0.12 + i * 0.05, 0.35)
    for i in range(8):   # coins
        n = n_(0.15)
        T.add(np.sin(2 * np.pi * rng.uniform(3000, 5000) * ts(n)) * env(n, 0.001, 0.04), 0.3 + i * 0.07, 0.2, rng.uniform(-0.6, 0.6))
    return T.master(drive=1.1, fade_in=0, fade_out=0.3)


def fx_buzzer():
    T = sfx(1.0)
    n = n_(0.8)
    T.add(lp_fast(osc("square", 110, n) + osc("square", 116, n), 2500) * env(n, 0.005, 0.8, s=0.9, hold=0.7), 0, 0.7)
    return T.master(drive=1.6, fade_in=0, fade_out=0.05)


def fx_notificacion():
    T = sfx(1.0)
    for i, m in enumerate((84, 91)):
        n = n_(0.6)
        T.add(np.sin(2 * np.pi * hz(m) * ts(n)) * np.exp(-ts(n) * 6), i * 0.12, 0.6)
    return T.master(drive=1.1, fade_in=0, fade_out=0.1)


def fx_laser():
    T = sfx(0.6)
    n = n_(0.4); t = ts(n)
    f = 2400 * np.exp(-t * 9) + 150
    T.add(np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.5 * env(n, 0.001, 0.25), 0, 0.8)
    return T.master(drive=1.2, fade_in=0, fade_out=0.05)


def fx_camara():
    T = sfx(0.6)
    for t in (0, 0.09):
        n = n_(0.06)
        T.add(hp_fast(rng.normal(size=n), 2000) * env(n, 0.001, 0.015), t, 0.8)
    T.add(np.sin(2 * np.pi * 1800 * ts(n_(0.03))) * env(n_(0.03), 0.001, 0.008), 0.005, 0.3)
    return T.master(drive=1.2, fade_in=0, fade_out=0.05)


def fx_reverse():
    T = sfx(2.0)
    n = n_(1.8)
    x = hp_fast(rng.normal(size=n), 4000) * np.exp(-ts(n) * 2.2)
    T.add(x[::-1] * 0.8, 0, 1)
    T.add(kick(140, 45, 0.3), 1.8, 0.6)
    return T.master(drive=1.3, fade_in=0, fade_out=0.15)


def fx_tictac():
    T = sfx(2.2)
    for i in range(4):
        n = n_(0.03)
        T.add(hp_fast(rng.normal(size=n), 2500 if i % 2 else 3500) * env(n, 0.0005, 0.006), i * 0.5, 0.9, 0.4 if i % 2 else -0.4)
    return T.master(drive=1.2, fade_in=0, fade_out=0.1)


def fx_boing():
    T = sfx(1.0)
    n = n_(0.8); t = ts(n)
    f = 180 + 120 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 3) + 300 * np.exp(-t * 6)
    T.add(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.4), 0, 1)
    return T.master(drive=1.2, fade_in=0, fade_out=0.1)


def fx_swipe():
    T = sfx(0.5)
    n = n_(0.4); t = ts(n)
    x = lowpass(rng.normal(size=n), 800 + 7000 * np.sin(np.pi * t / 0.4)) * np.sin(np.pi * t / 0.4) ** 1.5
    T.buf[:n, 0] += x * np.linspace(1, 0.2, n)
    T.buf[:n, 1] += x * np.linspace(0.2, 1, n)
    return T.master(drive=1.2, fade_in=0, fade_out=0.03)


def fx_zoom_in():
    T = sfx(0.9)
    n = n_(0.7); t = ts(n)
    f = 120 * 2 ** (t * 5)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / 0.7) ** 2 * 0.5 + lowpass(rng.normal(size=n), 300 + 8000 * (t / 0.7) ** 2) * (t / 0.7) ** 2
    T.add(x, 0, 0.9)
    T.add(kick(150, 50, 0.15), 0.7, 0.6)
    return T.master(drive=1.3, fade_in=0, fade_out=0.05)


def fx_sorpresa():
    T = sfx(1.4)
    for i, m in enumerate((72, 76, 79, 84)):
        n = n_(0.7)
        T.add(np.sin(2 * np.pi * hz(m) * ts(n)) * np.exp(-ts(n) * 4), i * 0.06, 0.4)
    n = n_(1.2)
    T.add(hp_fast(rng.normal(size=n), 6000) * np.exp(-ts(n) * 3) * 0.3, 0.2, 0.5)
    return T.master(drive=1.1, fade_in=0, fade_out=0.2)


def fx_fallo():
    T = sfx(1.6)
    for i, m in enumerate((67, 66, 65, 64)):          # sad trombone
        dur = 0.9 if i == 3 else 0.32
        n = n_(dur); t = ts(n)
        f = hz(m) * (1 + 0.012 * np.sin(2 * np.pi * 6 * t) * (t > 0.2))
        x = np.sin(2 * np.pi * np.cumsum(f) / SR)
        x = lowpass(np.sign(x) * np.abs(x) ** 0.6, 1800)
        T.add(x * env(n, 0.02, dur, s=0.8, hold=dur * 0.85), i * 0.34, 0.6)
    return T.master(drive=1.4, fade_in=0, fade_out=0.15)


def fx_exito():
    T = sfx(1.6)
    for i, m in enumerate((72, 76, 79)):
        n = n_(0.25)
        T.add(np.sin(2 * np.pi * hz(m) * ts(n)) * env(n, 0.003, 0.2), i * 0.1, 0.5)
    for m in (84, 88, 91):
        n = n_(1.2)
        T.add(np.sin(2 * np.pi * hz(m) * ts(n)) * np.exp(-ts(n) * 2.5), 0.32, 0.3)
    return T.master(drive=1.1, fade_in=0, fade_out=0.2)


def fx_dramatico():
    T = sfx(2.5)
    for i, m in enumerate((55, 55, 55, 51)):          # dun dun dun duuun
        dur = 1.2 if i == 3 else 0.22
        T.add(brass([m, m + 7, m + 12], dur), i * 0.28, 0.8)
    T.add(tom(31, 1.0), 0.84, 0.8)
    return T.master(drive=1.4, fade_in=0, fade_out=0.4)


def fx_resorte():
    T = sfx(0.8)
    n = n_(0.6); t = ts(n)
    f = 300 + 900 * (t / 0.6) + 150 * np.sin(2 * np.pi * 25 * t)
    T.add(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.4), 0, 0.8)
    return T.master(drive=1.2, fade_in=0, fade_out=0.05)


def fx_deslizar():
    T = sfx(1.0)
    n = n_(0.8); t = ts(n)
    f = 1400 * np.exp(-t * 3) + 200                    # cartoon slide whistle down
    T.add(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.01, 0.8, s=0.8, hold=0.7), 0, 0.6)
    return T.master(drive=1.1, fade_in=0, fade_out=0.05)


def fx_golpe():
    T = sfx(0.8)
    T.add(kick(200, 60, 0.12), 0, 1)
    T.add(hp_fast(rng.normal(size=n_(0.12)), 1500) * env(n_(0.12), 0.001, 0.03), 0, 0.7)
    return T.master(drive=2.0, fade_in=0, fade_out=0.1)


def fx_campana():
    T = sfx(2.5)
    n = n_(2.4); t = ts(n)
    x = sum(np.sin(2 * np.pi * 523 * r * t) * np.exp(-t * (1 + i)) / (i + 1) for i, r in enumerate([1, 2.4, 3.0, 4.5, 5.9]))
    T.add(x, 0, 0.7)
    return T.master(drive=1.1, fade_in=0, fade_out=0.4)


def fx_corazon():
    T = sfx(1.6)
    for t0 in (0, 0.22, 0.8, 1.02):
        T.add(lp_fast(kick(40, 45, 0.09), 400), t0, 1 if t0 in (0, 0.8) else 0.7)
    return T.master(drive=1.6, fade_in=0, fade_out=0.1)


def fx_viento():
    T = sfx(2.5)
    n = n_(2.4); t = ts(n)
    x = lowpass(rng.normal(size=n), 400 + 800 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.6 * t)))
    T.add(x * np.sin(np.pi * t / 2.4) * 3, 0, 0.8)
    return T.master(drive=1.2, fade_in=0, fade_out=0.3)


def fx_tecleo():
    T = sfx(1.6)
    t = 0.0
    while t < 1.4:
        n = n_(0.02)
        T.add(hp_fast(rng.normal(size=n), 2500) * env(n, 0.0005, 0.006), t, rng.uniform(0.4, 0.8), rng.uniform(-0.3, 0.3))
        t += rng.uniform(0.06, 0.14)
    return T.master(drive=1.2, fade_in=0, fade_out=0.1)


def fx_moneda():
    T = sfx(0.8)
    for i, m in enumerate((83, 88)):
        n = n_(0.5 if i else 0.08)
        T.add(osc("square", hz(m), n) * env(n, 0.001, 0.4 if i else 0.07, s=0.0), i * 0.08, 0.35)
    return T.master(drive=1.1, fade_in=0, fade_out=0.05)


def fx_subida_corta():
    T = sfx(1.2)
    n = n_(1.0); t = ts(n)
    x = lowpass(rng.normal(size=n), 300 + 9000 * t ** 2) * t ** 2
    T.add(x, 0, 1)
    return T.master(drive=1.3, fade_in=0, fade_out=0.02)


SOUNDS = {
    "impacto": ("Impacto épico", fx_impacto),
    "boom": ("Boom cinematográfico", fx_boom),
    "explosion": ("Explosión", fx_explosion),
    "trueno": ("Trueno", fx_trueno),
    "golpe-bajo": ("Golpe de bajo", fx_golpe_bajo),
    "riser": ("Subida + golpe", fx_riser),
    "whoosh": ("Whoosh", fx_whoosh),
    "glitch": ("Glitch", fx_glitch),
    "suspenso": ("Tensión", fx_suspenso),
    "victoria": ("Victoria", fx_victoria),
    "ding": ("Ding", fx_ding),
    "scratch": ("Disco rayado", fx_record_scratch),
    "pop": ("Pop", fx_pop),
    "aplausos": ("Aplausos", fx_aplausos),
    "redoble": ("Redoble", fx_redoble),
    "bocina": ("Bocina", fx_bocina),
    "cash": ("Caja registradora", fx_cash),
    "buzzer": ("Error", fx_buzzer),
    "notificacion": ("Notificación", fx_notificacion),
    "laser": ("Láser", fx_laser),
    "camara": ("Cámara", fx_camara),
    "reverse": ("Reversa + golpe", fx_reverse),
    "tictac": ("Tic tac", fx_tictac),
    "boing": ("Boing", fx_boing),
    "swipe": ("Swipe", fx_swipe),
    "zoomin": ("Zoom in", fx_zoom_in),
    "sorpresa": ("Sorpresa", fx_sorpresa),
    "fallo": ("Fallo", fx_fallo),
    "exito": ("Éxito", fx_exito),
    "dramatico": ("Dramático", fx_dramatico),
    "resorte": ("Resorte", fx_resorte),
    "deslizar": ("Deslizar", fx_deslizar),
    "golpe": ("Golpe", fx_golpe),
    "campana": ("Campana", fx_campana),
    "corazon": ("Latido", fx_corazon),
    "viento": ("Viento", fx_viento),
    "tecleo": ("Tecleo", fx_tecleo),
    "moneda": ("Moneda", fx_moneda),
    "subida": ("Subida corta", fx_subida_corta),
}


def write_mp3(x, dest: Path, bitrate="160k"):
    dest.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        with wave.open(tmp.name, "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", tmp.name,
                        "-c:a", "libmp3lame", "-b:a", bitrate, str(dest)], check=True)


if __name__ == "__main__":
    only = set(sys.argv[1:])
    for key, (name, fn) in SONGS.items():
        if not only or key in only:
            write_mp3(fn(), ROOT / "music" / f"{key}.mp3")
            print("music", key)
    for key, (name, fn) in SOUNDS.items():
        if not only or key in only:
            write_mp3(fn(), ROOT / "sounds" / f"{key}.mp3", "192k")
            print("sound", key)
