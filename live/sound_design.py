"""Countdown, steal music and TV effects. See score.py for the vocal theme.

Run offline on macOS with the instrument libraries listed in README.md.
Only the finished stereo mixes go to the TV. Times below are seconds.
"""

import os
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
import pyloudnorm as loud
import soundfile as sf
from pedalboard import Compressor, Pedalboard
from scipy import ndimage, signal

R = 48000
TAU = 2 * np.pi
ROOT = Path(
    os.getenv("LOGIC_SAMPLES", Path.home() / "Music/Logic Pro Library.bundle/Samples")
)
LOOPS = Path(os.getenv("DISCO_LOOPS", "/Library/Audio/Apple Loops/Apple/09 Disco Funk"))
DEST = Path(__file__).parent / "assets"
rng = np.random.default_rng(120)


def time(d):
    return np.arange(round(d * R)) / R


def hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def filt(x, f, kind="lowpass", order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=R, output="sos"), x, axis=0)


def edge(x, a=0.002, r=0.03):
    y = x.copy()
    for z, d in [(y, a), (y[::-1], r)]:
        n = min(len(y), round(d * R))
        if n:
            z[:n] *= np.sin(np.linspace(0, np.pi / 2, n))[:, None] ** 2
    return y


def stereo(x):
    return np.repeat(x[:, None], 2, axis=1) if x.ndim == 1 else x


def norm(x):
    # Match short-term energy instead of matching sample peaks.
    e = ndimage.uniform_filter1d(
        np.mean(stereo(x) ** 2, axis=1), min(len(x), 2400), mode="constant"
    )
    return x / max(1e-7, np.sqrt(e.max()))


def rate(x, semitones):
    return signal.resample_poly(x, 1000, round(1000 * 2 ** (semitones / 12)), axis=0)


@lru_cache(None)
def read(path):
    if path.suffix == ".caf":
        with tempfile.TemporaryDirectory() as d:
            wav = Path(d) / "audio.wav"
            subprocess.run(
                ["afconvert", str(path), str(wav), "-f", "WAVE", "-d", "LEF32@48000"],
                check=True,
            )
            return sf.read(wav, always_2d=True)[0]
    x, sr = sf.read(path, always_2d=True, frames=144000)
    if sr != R:
        x = signal.resample_poly(x, R, sr, axis=0)
    start = max(0, np.argmax(abs(x).max(axis=1) > abs(x).max() * 0.055) - 96)
    x = x[start:]
    return np.repeat(x, 2, axis=1) if x.shape[1] == 1 else x


def begin(duration):
    global N, dry, room, echo, instruments, kicks
    N = round(R * duration)
    dry, room, echo, instruments = [
        np.zeros((N + R * 4, 2), dtype="f") for _ in range(4)
    ]
    kicks = []


def add(bus, at, y):
    i = round(at * R)
    a = max(0, -i)
    b = min(len(y), len(bus) - i)
    if b > a:
        bus[i + a : i + b] += y[a:b]


def put(
    at, x, level, pan=0, space=0.08, delay=0, music=False, attack=0.001, release=0.025
):
    y = edge(norm(stereo(x)), attack, release) * level * np.sqrt([1 - pan, 1 + pan])
    add(instruments if music else dry, at, y)
    if space:
        add(room, at, y * space)
    if delay:
        add(echo, at, y * delay)


def finish(name, target=-13, loop=False):
    # Let the kick through the bass and chord attacks. Preserve the original
    # transients on drums, vocal pickups and game cues.
    for at in kicks:
        t = time(0.24)
        i = round(at * R)
        instruments[i : i + len(t)] *= np.interp(
            t, [0, 0.008, 0.048, 0.18, 0.24], [1, 0.38, 0.43, 0.95, 1]
        )[:, None]
    dry[:] += instruments
    e = filt(filt(echo, 320, "highpass"), 5400)
    for j, (dt, g) in enumerate(
        [(0.375, 1), (0.625, 0.54), (0.875, 0.32), (1.375, 0.13)]
    ):
        add(dry, dt, (e[:, ::-1] if j % 2 == 0 else e) * g)
    t = time(1.4)
    for ch in range(2):
        ir = rng.normal(size=len(t)) * np.exp(-5.3 * t) * np.minimum(1, t / 0.048)
        ir /= np.linalg.norm(ir)
        for dt, g in [(0.018, 0.56), (0.036, 0.48), (0.064, 0.28), (0.094, 0.16)]:
            ir[round((dt + 0.007 * ch) * R)] += g
        wet = signal.oaconvolve(room[:, ch] * 0.8 + room[:, 1 - ch] * 0.35, ir)[
            : len(dry)
        ]
        dry[:, ch] += filt(filt(wet, 240, "highpass"), 6800)
    # Keep the original performance order for seeded variation in later
    # effects, but never overwrite the four cues now produced by score.py.
    if name in {"theme", "round", "play", "victory"}:
        return
    y = filt(dry, 30, "highpass").astype("f")
    if name in {"clock", "steal"}:
        # Leave headroom for venue subs. Keep the bass audible on small TVs
        # through its upper harmonics and widen only the upper stereo image.
        low = signal.sosfiltfilt(signal.butter(2, 115, fs=R, output="sos"), y, axis=0)
        y -= low * (0.52 if name == "clock" else 0.31)
        y += 0.095 * filt(np.tanh(2.1 * low), 125, "highpass")
        side = filt(y[:, 0] - y[:, 1], 210, "highpass") * 0.21
        y[:, 0] += side
        y[:, 1] -= side
    if loop:
        y[: len(y) - N] += y[N:]
        y = np.concatenate((y[N - R : N], y[:N], y[:R]))
    else:
        y = edge(y[:N], 0.0006, min(0.32, N / R * 0.22))
    y /= 6 * np.sqrt(np.mean(y * y))
    y = Pedalboard(
        [Compressor(threshold_db=-15, ratio=2.8, attack_ms=19, release_ms=100)]
    )(y.T, R).T
    if loop:
        y = edge(y[R : R + N], 0.004, 0.004)
    meter = loud.Meter(R, block_size=min(0.4, N / R * 0.8))
    for _ in range(3):
        y *= 10 ** ((target - meter.integrated_loudness(y)) / 20)
        peak = ndimage.maximum_filter1d(abs(y).max(axis=1), int(0.022 * R))
        gain = np.minimum(1, 0.80 / np.maximum(peak, 1e-6))
        y *= ndimage.uniform_filter1d(gain, int(0.009 * R))[:, None]
    print(
        name,
        N / R,
        round(meter.integrated_loudness(y), 1),
        round(float(abs(y).max()), 3),
        flush=True,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "f32le",
            "-ar",
            str(R),
            "-ac",
            "2",
            "-i",
            "-",
            "-b:a",
            "256k",
            str(DEST / (name + ".mp3")),
        ],
        input=y.astype("f").tobytes(),
        check=True,
    )


@lru_cache(None)
def kit(key, pack="Neon", shift=0):
    p = (
        ROOT
        / "Drums & Percussion/Electronic Drums"
        / pack
        / (key + "_" + pack.replace(" ", "") + "_GB.aif")
    )
    return rate(read(p), shift)


def kick(at, v=1):
    kicks.append(at)
    put(at, kit("Kick_1", "Big Room")[:21000], 1.04 * v, space=0, attack=0.00025)
    put(at, filt(kit("Kick_2"), 140, "highpass")[:7000], 0.44 * v, space=0.025)


def clap(at, v=1):
    put(at, kit("Snare_2", "After Party", -1), 0.60 * v, space=0.15)
    put(at + 0.006, kit("Clap_1", "Big Room"), 0.48 * v, -0.28, 0.21)
    put(at + 0.013, kit("Clap_2"), 0.46 * v, 0.36, 0.19)


def hat(at, v, opened=False):
    put(
        at,
        kit("Hi-Hat_Open" if opened else "Hi-Hat_1", "Neon", rng.choice([-1, 0, 1]))[
            : 11000 if opened else 3900
        ],
        v,
        0.24,
        0.05,
    )


def crash(at, v=0.30):
    put(at, kit("Crash", "After Party"), v, -0.15, 0.14, release=0.25)


def sweep(at, d, v, up=True):
    t = time(d)
    u = t / d if up else 1 - t / d
    n = rng.normal(size=(len(t), 2))
    x = (filt(n, 1800) * (1 - u[:, None]) + filt(n, 11000) * u[:, None]) * u[
        :, None
    ] ** 2
    put(at, filt(x, 450, "highpass"), v, space=0.22, release=0.012 if up else 0.15)


def drop(at, v=1):
    t = time(0.68)
    x = np.sin(TAU * (46 * t + 3.7 * (1 - np.exp(-t * 42)))) * np.exp(-t * 6)
    put(at, np.tanh(x * 1.8), 0.86 * v, space=0.015)
    put(at, kit("Thump", "Neon")[:18000], 0.45 * v, space=0.16)


def bell(at, n, d, v, pan=0, delay=0.13):
    t = time(d)
    p = TAU * hz(n) * t
    x = sum(
        g
        * np.sin(k * p + 0.38 * np.exp(-90 * t) * np.sin(3 * p))
        * np.exp(-t * (4 + decay) / d)
        for k, g, decay in [
            (1, 1, 0),
            (2, 0.46, 2),
            (3.01, 0.21, 5),
            (4.02, 0.15, 7),
            (5.42, 0.09, 11),
        ]
    )
    put(at, x, v, pan, 0.24, delay, attack=0.0018)


def pluck(at, n, d, v, pan=0, delay=0.16):
    t = time(d)
    p = TAU * hz(n) * t
    # A bright FM attack blooms into two detuned, wider voices.
    x = np.stack(
        [
            np.sin(p * k + (1.7 * np.exp(-t * 18) + 0.15) * np.sin(2 * p * k))
            + 0.35 * np.sin(2 * p * k)
            for k in (0.997, 1.003)
        ],
        axis=1,
    )
    put(at, x * np.exp(-t[:, None] * 2.5 / d), v, pan, 0.16, delay, True, release=0.05)


@lru_cache(120)
def strings(n, d):
    t = time(d)
    x = np.zeros((len(t), 2))
    for k, pan in [(-0.13, -0.82), (-0.05, 0.42), (0.02, -0.2), (0.09, 0.82)]:
        p = TAU * hz(n + k) * t + rng.uniform(0, TAU)
        voice = sum(np.sin(h * p) / h for h in range(1, min(25, int(18000 / hz(n)))))
        x += voice[:, None] * np.sqrt([1 - pan, 1 + pan])
    return x


def chord(at, notes, d, v, pad=False):
    for i, n in enumerate(notes):
        x = strings(n, d)
        t = time(d)[:, None]
        y = filt(x, 1700 if pad else 2900)
        if not pad:
            y = (y + filt(x, 6500) * np.exp(-15 * t)) * (0.48 + 0.52 * np.exp(-8 * t))
        put(
            at + i * 0.004,
            y,
            v / np.sqrt(len(notes)),
            (i - 1.5) * 0.13,
            0.14,
            0.04,
            True,
            0.065 if pad else 0.008,
            min(0.12, d * 0.3),
        )


def vocal(at, n, d, v, take=2, pan=0):
    # Pitch the recorded syllables down to make a compact, lower vocal chop.
    pitches = {67: "G3", 70: "A#3", 73: "C#4", 76: "E4", 79: "G4", 81: "A4", 84: "C5"}
    src = min(pitches, key=lambda k: abs(k - n - 4))
    folder = (
        ROOT
        / "Alchemy Samples/Vocals/Solo Vocals/Staccato/Eleanor Staccato/Eleanor Stacc Aa"
    )
    x = rate(
        read(folder / f"Eleanor Stacc Aa {take} {pitches[src]}.wav"), n - src + 0.10
    )
    x = filt(filt(x[: round(R * d)], 220, "highpass"), 8100)
    put(
        at,
        np.tanh(norm(x) * 0.52),
        v,
        pan,
        0.20,
        0.19,
        True,
        0.006,
        min(0.065, d * 0.24),
    )


@lru_cache(100)
def bassline(n, d):
    notes = {
        28: "E1",
        31: "G1",
        33: "A1",
        35: "B1",
        36: "C2",
        38: "D2",
        40: "E2",
        43: "G2",
        45: "A2",
        47: "B2",
        48: "C3",
        50: "D3",
        52: "E3",
        55: "G3",
    }
    src = min(notes, key=lambda k: abs(k - n))
    x = read(
        ROOT / "z_Legacy/Bass/Fingerstyle Electric Bass" / f"IBFILA1{notes[src]}X05.aif"
    )
    x = rate(x[: R * 2], n - src - 0.08)[: round(d * R)].mean(axis=1)
    t = np.arange(len(x)) / R
    p = TAU * hz(n) * t
    return np.tanh(
        0.47 * norm(x)
        + 0.52 * np.sin(p + 0.35 * np.sin(p) * np.exp(-t * 14))
        + 0.14 * np.sin(2 * p)
    )


def bass(at, n, d, v):
    put(
        at,
        bassline(n, d),
        v,
        space=0.008,
        music=True,
        attack=0.003,
        release=min(0.045, d * 0.22),
    )


def guitar(at, n, v, alternate=False):
    # Cut individual octave scratches out of a live guitar take. Re-pitch
    # each attack independently so the player follows the new bass line.
    x = read(LOOPS / "Down With It Funk Guitar 01.caf")
    start = round(R * 60 / 116 * (2 if alternate else 0))
    for beat, length, g in [
        (0, 0.235, 1),
        (0.25, 0.23, 0.6),
        (0.5, 0.265, 0.85),
        (0.75, 0.20, 0.52),
        (1, 0.25, 0.8),
    ]:
        i = start + round(beat * R * 60 / 116)
        y = rate(x[i : i + round(0.18 * R)], n - 64)[: round(length * R / 2)]
        put(
            at + beat * 0.5,
            filt(y, 230, "highpass"),
            v * g,
            -0.43,
            0.16,
            0.065,
            True,
            release=0.018,
        )


# Em7, Cadd9, G, D. A recurring pickup answers the opening vocal phrase.
CHANGES = [
    (28, [55, 59, 62, 64]),
    (36, [55, 60, 62, 64]),
    (31, [55, 59, 62, 67]),
    (38, [54, 57, 62, 66]),
]
HOOK = [
    [
        (0, 71, 0.32),
        (0.375, 71, 0.14),
        (0.625, 74, 0.22),
        (1, 76, 0.44),
        (1.75, 79, 0.20),
    ],
    [(0, 76, 0.48), (0.75, 74, 0.21), (1, 72, 0.32), (1.5, 71, 0.17), (1.75, 67, 0.20)],
    [
        (0, 71, 0.30),
        (0.375, 71, 0.15),
        (0.625, 74, 0.22),
        (1, 79, 0.43),
        (1.625, 76, 0.24),
    ],
    [(0, 74, 0.38), (0.5, 69, 0.20), (0.875, 71, 0.15), (1.125, 69, 0.38)],
]


def hook(at, j, voice=True, big=False, ending=False):
    notes = (
        HOOK[j]
        if not ending
        else [
            (0, 74, 0.26),
            (0.375, 76, 0.21),
            (0.75, 78, 0.31),
            (1.25, 74, 0.31),
            (1.75, 69, 0.20),
        ]
    )
    for i, (dt, n, d) in enumerate(notes):
        a = at + dt
        pluck(a, n, d + 0.09, 0.29 if voice else 0.46)
        if voice:
            vocal(a + 0.003, n, d, 0.43, 2)
            if big:
                vocal(a + 0.019, n - 12, d, 0.19, 1, 0.35)
        if i == 0 or (big and i == 3):
            bell(a, n + 12, 0.6, 0.10, 0.18)


def groove(at, j, energy=1, fill=False, half=False):
    root, notes = CHANGES[j]
    for i in range(4):
        t = at + i * 0.5
        if (not half or i in (0, 3)) and not (fill and i == 3):
            kick(t, 0.95)
        if i in ([2] if half else [1, 3]):
            clap(t + 0.009, 0.94)
        if fill and i == 3:
            continue
        hat(t + 0.25, 0.19 * energy, i % 2 == 1 and energy >= 1)
        hat(t + 0.132, 0.062 * energy)
        if i % 2:
            hat(t + 0.39, 0.091 * energy)
        put(
            t + 0.008,
            kit("Shaker_1", "After Party")[:6500],
            0.086 * energy,
            -0.38,
            0.06,
        )
    if fill:
        for i in range(4):
            put(
                at + 1.5 + i * 0.125,
                kit(["Tom_High", "Snare_1", "Tom_Mid", "Tom_Low"][i]),
                0.29 + i * 0.065,
                (i - 1.5) * 0.26,
                0.13,
            )
    if j % 2:
        pattern = [
            (0, 0, 0.30),
            (0.375, 12, 0.11),
            (0.625, 0, 0.28),
            (1, 7, 0.19),
            (1.25, 12, 0.16),
            (1.625, 7, 0.14),
            (1.75, 0, 0.21),
        ]
    else:
        pattern = [
            (0, 0, 0.36),
            (0.5, 0, 0.14),
            (0.75, 12, 0.18),
            (1.125, 7, 0.20),
            (1.5, 0, 0.17),
            (1.75, 12, 0.16),
        ]
    for dt, k, d in pattern:
        if fill and dt >= 1.5:
            continue
        bass(at + dt, root + k, d, 0.71 if k == 0 else 0.52)
    chord(at, notes, 1.98, 0.17, True)
    for dt, d in [(0.25, 0.17), (0.75, 0.24), (1.375, 0.18), (1.75, 0.17)]:
        if not (fill and dt >= 1.5):
            chord(at + dt, notes, d, 0.29 * energy)
    guitar(at + (0.5 if j % 2 else 0.125), [64, 64, 67, 62][j], 0.31, j % 2)


def build(at, d):
    sweep(at, d, 0.37)
    for i in range(round(d * 8)):
        if i < d * 4 and i % 2:
            continue
        f = i / (d * 8)
        put(
            at + i / 8,
            kit("Snare_1", "After Party", round(5 * f) - 3)[:6500],
            0.09 + 0.29 * f,
            0.17 * np.sin(i),
            0.12,
        )


def theme():
    begin(64)
    for bar in range(32):
        a = bar * 2
        j = bar % 4
        if bar in (0, 8, 16, 24):
            crash(a)
            sweep(a, 1.22, 0.24, False)
        if 16 <= bar < 20:
            # Drop to half time for four bars. Leave space for the guitar.
            groove(a, j, 0.36, False, True)
            for i, n in enumerate(CHANGES[j][1]):
                pluck(a + 0.125 + i * 0.25, n + 12, 0.46, 0.28, 0.26)
        elif 20 <= bar < 24:
            root, notes = CHANGES[j]
            chord(a, notes, 1.92, 0.38, True)
            for i in range(4):
                if bar != 23 or i < 2:
                    kick(a + i * 0.5, 0.78)
                bass(a + i * 0.5, root, 0.31, 0.53)
                pluck(a + i * 0.5 + 0.25, notes[(i + 1) % 4] + 12, 0.23, 0.34)
            if bar == 22:
                build(a, 3.85)
            if bar == 23:
                vocal(a + 1.6, 74, 0.27, 0.52)
        else:
            groove(a, j, 1.12 if bar >= 24 else 1, bar % 4 == 3)
            if 8 <= bar < 12:
                # Instrumental response. Short offbeat chord hits replace the vocal.
                for dt, k in [(0, 2), (0.625, 1), (1.25, 3), (1.625, 2)]:
                    n = CHANGES[j][1][k] + 12
                    pluck(a + dt, n, 0.32, 0.42)
                    if dt == 0:
                        chord(a, [n - 12, n - 5, n], 0.23, 0.30)
            else:
                hook(
                    a, j, bar < 8 or bar >= 24, 4 <= bar < 8 or bar >= 24, bar % 8 == 7
                )
            if bar % 8 == 7:
                sweep(a + 0.02, 1.96, 0.28)
            if bar >= 24:
                for i in range(4):
                    put(a + 0.5 * i, kit("Ride", "Neon")[:18000], 0.088, 0.38, 0.11)
    finish("theme", loop=True)


def beds():
    begin(16)
    for bar in range(8):
        a = 2 * bar
        j = bar % 4
        root, notes = CHANGES[j]
        chord(a, notes, 1.97, 0.23, True)
        for i in range(4):
            if i in (0, 2):
                kick(a + i * 0.5, 0.55)
            else:
                put(a + i * 0.5, kit("Clap_2")[:5200], 0.18, space=0.16)
            hat(a + i * 0.5 + 0.25, 0.10)
        for dt, k, d in [(0, 0, 0.42), (0.75, 12, 0.18), (1, 0, 0.38), (1.625, 7, 0.2)]:
            bass(a + dt, root + k, d, 0.49)
        if bar % 2 == 0:
            guitar(a + 0.5, [64, 64, 67, 62][j], 0.23)
        else:
            for i, k in enumerate([1, 2, 3]):
                pluck(a + 0.25 + i * 0.5, notes[k], 0.34, 0.21)
    finish("play", -16, True)
    begin(20)
    for bar in range(10):
        a = bar * 2
        root = [28, 28, 36, 38, 28][bar % 5]
        for i in range(4):
            t = a + i * 0.5
            kick(t, 0.84)
            hat(t + 0.25, 0.15, bar >= 7)
            if i % 2:
                clap(t, 0.54)
            bass(t + 0.125, root, 0.31, 0.56)
            for k in range(2 if bar < 7 else 4):
                n = [64, 71, 76, 74][(2 * i + k) % 4]
                pluck(
                    t + 0.125 * k * (2 if bar < 7 else 1),
                    n,
                    0.155,
                    0.24 if k == 0 else 0.16,
                    (-1) ** k * 0.32,
                    0.04,
                )
        if bar in (0, 5):
            sweep(a, 1, 0.18, False)
        if bar == 9:
            build(a, 1.97)
    finish("clock", -15, True)


def stings():
    begin(3.25)
    kick(0)
    crash(0)
    clap(0.51)
    kick(0.75)
    for dt, n in [(0, 71), (0.375, 74), (0.75, 76)]:
        vocal(dt, n, 0.26 if dt < 0.7 else 0.54, 0.48)
        pluck(dt, n, 0.5, 0.44)
        chord(dt, [55, 59, 62, 64], 0.22 if dt < 0.7 else 0.76, 0.51)
        bass(dt, 28, 0.26 if dt < 0.7 else 0.61, 0.66)
    sweep(0.76, 1.1, 0.30, False)
    finish("round")
    begin(8)
    for j in range(3):
        a = j * 2
        groove(a, j, 1.12, j == 2)
        if j < 2:
            hook(a, j, True, True)
        else:
            for dt, n in [(0, 71), (0.375, 74), (0.625, 76), (1, 79), (1.5, 81)]:
                vocal(a + dt, n, 0.26, 0.5)
                pluck(a + dt, n, 0.36, 0.4)
    crash(0)
    sweep(4.1, 1.88, 0.32)
    kick(6)
    clap(6)
    crash(6)
    bass(6, 31, 0.95, 0.78)
    chord(6, [55, 59, 62, 67], 1.1, 0.69)
    vocal(6, 79, 0.62, 0.48)
    for i, n in enumerate([79, 83, 86, 91]):
        bell(6 + i * 0.061, n, 1.12, 0.26)
    finish("victory", -12.6)
    begin(2.15)
    drop(0)
    sweep(0.01, 1.02, 0.27)
    for i, dt in enumerate([0, 0.375, 0.625, 1]):
        bass(dt, 28, 0.20, 0.78)
        chord(dt, [52, 59, 66], 0.23, 0.57)
        put(dt, kit("Tom_Low"), 0.55, space=0.22)
        if i == 3:
            crash(dt, 0.32)
    finish("steal")


def snap(at, v=1):
    put(at, kit("Click", "After Party")[:4400], 0.33 * v, space=0.08)
    put(at + 0.009, kit("Block")[:4900], 0.24 * v, space=0.11)


def glide(at, start, end, d, v):
    t = time(d)
    f = start * (end / start) ** (t / d)
    p = TAU * np.cumsum(f) / R
    put(
        at,
        np.sin(p + 0.45 * np.sin(p * 2)) * np.exp(-2 * t / d),
        v,
        space=0.12,
        release=0.04,
    )


def reward(top):
    # The outgoing tile crosses edge-on at 165 ms. Land the brightest
    # note there, with a short physical click at the host's tap.
    begin(1.83 if top else 1.16)
    snap(0)
    sweep(0, 0.165, 0.20)
    bell(0, 83 if top else 79, 0.49, 0.34, delay=0)
    glide(0.042, 350, 1080, 0.123, 0.14)
    bell(0.164, 88 if top else 86, 0.92, 0.50, delay=0.055)
    pluck(0.164, 76 if top else 74, 0.47, 0.38, delay=0.05)
    put(0.164, kit("Clap_1", "After Party")[:5000], 0.19, space=0.24)
    if top:
        drop(0.155, 0.63)
        for i, n in enumerate([79, 83, 86, 91]):
            bell(0.206 + i * 0.054, n, 0.91, 0.23, -0.38 + 0.26 * i, 0.12)
        chord(0.164, [55, 59, 64, 67], 0.43, 0.34)
        sweep(0.17, 0.68, 0.17, False)
    finish("top" if top else "correct", -14)


def wrong(index):
    # A deliberately rough, falling two-reed buzzer over a tight drum hit.
    # The third X adds a low octave and a longer release before the steal.
    begin([1.36, 1.51, 1.66][index])
    d = [0.64, 0.76, 0.88][index]
    t = time(d)
    f = [154, 142, 130][index] * (1 + 0.37 * np.exp(-t * 38) - 0.14 * (t / d) ** 2)
    p = TAU * np.cumsum(f) / R
    reeds = []
    for ratio in [1, 1.034]:
        z = p * ratio + 0.13 * np.sin(2 * p) + 0.05 * np.sin(TAU * 55 * t)
        reed = sum(np.sin(k * z + 0.18 * k) / k**0.75 for k in range(1, 18))
        reeds.append(reed)
    x = np.tanh(2.6 * (reeds[0] + 0.72 * reeds[1]))
    x = filt(x, 2800) + 0.43 * filt(x, [500, 1300], "bandpass")
    x *= 1 - 0.10 * np.sin(TAU * 49 * t)
    put(0, x, 0.72, space=0.19, release=0.081)
    put(0, np.tanh(np.sin(p / 2) * 1.7), 0.37 + 0.07 * index, space=0.04, release=0.11)
    if index == 2:
        put(0, np.sin(p / 4), 0.25, space=0, release=0.17)
    drop(0, 1.18)
    clap(0, 0.80)
    sweep(0.01, 0.37, 0.20, False)
    glide(d - 0.095, 220, 63, 0.18, 0.25)
    finish(["strike", "strike2", "strike3"][index], -12.8)


def effects():
    reward(False)
    reward(True)
    for i in range(3):
        wrong(i)
    begin(0.94)
    drop(0, 0.86)
    snap(0)
    glide(0, 190, 800, 0.104, 0.38)
    for i, n in enumerate([64, 71, 76]):
        pluck(i * 0.064, n, 0.37, 0.49, delay=0.055)
    bell(0.13, 83, 0.60, 0.29)
    finish("buzz", -13.5)
    begin(0.59)
    snap(0, 0.72)
    pluck(0, 69, 0.15, 0.29, delay=0)
    pluck(0.107, 76, 0.29, 0.37, delay=0)
    finish("arm", -17)
    begin(0.47)
    snap(0)
    sweep(0, 0.105, 0.22)
    glide(0.065, 320, 585, 0.112, 0.36)
    finish("turn", -17)
    begin(0.76)
    for i, n in enumerate([71, 67, 71, 67]):
        snap(i * 0.113, 0.62)
        pluck(i * 0.113, n, 0.14, 0.35, delay=0)
    finish("duplicate", -15)
    begin(0.24)
    snap(0, 0.85)
    bell(0, 83, 0.15, 0.29, delay=0)
    finish("tick", -17)
    begin(1.27)
    drop(0, 0.65)
    for i, n in enumerate([76, 71, 64]):
        snap(i * 0.118)
        pluck(i * 0.118, n, 0.38, 0.47, delay=0.045)
    finish("end", -14.5)
    begin(0.82)
    snap(0)
    glide(0.012, 380, 91, 0.32, 0.41)
    put(0.085, kit("Tom_Low"), 0.52, space=0.19)
    finish("zero", -15)


if __name__ == "__main__":
    stings()
    beds()
    theme()
    effects()
