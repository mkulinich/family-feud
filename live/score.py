"""Home Field, an original sports broadcast score for the live board.

Offline only. See README for the two sample libraries. Only finished mixes ship.
Run with VSCO pointing to the VSCO-2-CE sample tree and optionally ORCHESTRA
pointing to the installed Apple orchestral instrument folder.
"""

import os, re, subprocess
from pathlib import Path
from functools import lru_cache
import numpy as np
import soundfile as sf
import pyloudnorm as loud
from scipy import signal, ndimage
from pedalboard import Compressor, Pedalboard

R = 48000
V = Path(os.environ["VSCO"])
A = Path(
    os.environ.get(
        "ORCHESTRA",
        Path.home() / "Music/Logic Pro Library.bundle/Samples/z_Legacy/Orchestral",
    )
)
DEST = Path(__file__).parent / "assets"
rng = np.random.default_rng(71)
pi = np.pi
drums = {p.stem: p for p in (V / "VSCO 1 Percussion").rglob("*.wav")}


def filt(x, f, kind="highpass"):
    return signal.sosfilt(
        signal.butter(2, f, kind, fs=R, output="sos"), x, axis=0
    ).astype("f")


@lru_cache(180)
def read(path):
    y, sr = sf.read(path, dtype="float32", always_2d=True, frames=48000 * 8)
    if y.shape[1] == 1:
        y = np.repeat(y, 2, axis=1)
    if sr != R:
        y = signal.resample_poly(y, R, sr, axis=0)
    # Align the players by the attack, retaining the breath before the note.
    level = np.max(abs(y), axis=1)
    i = max(0, np.argmax(level > level.max() * 0.13) - int(0.009 * R))
    y = y[i:].copy()
    power = ndimage.uniform_filter1d(np.mean(y * y, axis=1), int(0.095 * R))
    return y / np.sqrt(power.max())


def bank(folder, pattern, octave):
    result = []
    for p in sorted(folder.glob(pattern)):
        m = re.search(r"_([A-G])(#?)(\d)(?:_|\.)", p.name)
        if m:
            result.append(
                (12 * (int(m[3]) + octave) + "C D EF G A B".index(m[1]) + bool(m[2]), p)
            )
    if not result:
        raise ValueError(f"Missing instrument in {folder}/{pattern}")
    return result


banks = {}
for name, section, dynamic in [
    ("horn", "French Horns", "f"),
    ("trumpet", "Trumpets", "f"),
    ("bone", "Trombones", "ff"),
    ("tuba", "Tuba Solo", "mf"),
]:
    for short, art in [
        (False, "nA_sus_" + dynamic),
        (True, "stac_" + ("ff" if name == "tuba" else dynamic) + "1"),
    ]:
        banks[name, short] = bank(A / section, "*" + art + "/*.wav", 1)
for name, section in [("cello", "Cello"), ("violin", "Violin"), ("viola", "Viola")]:
    for short, art in [(True, "[Ss]pic"), (False, "sus[Vv]ib")]:
        if not short and name != "violin":
            continue
        banks[name, short] = bank(
            V / "Strings" / (section + " Section"), art + "/*_v2*.wav", 2
        )


def start(bpm, beats):
    global B, N, out, send
    B = 60 / bpm
    N = round(beats * B * R)
    out = np.zeros((N + 4 * R, 2), "f")
    send = np.zeros_like(out)


def put(at, y, g, pan=0, room=0.26):
    i = round(at * B * R)
    if i < 0:
        i += N
    y = y[: len(out) - i]
    if y.ndim == 1:
        y = y[:, None]
    z = y * np.sqrt([1 - pan, 1 + pan]) * g
    out[i : i + len(z)] += z
    send[i : i + len(z)] += z * room


def shifted(path, ratio, seconds):
    x = read(path)
    pos = np.arange(min(round(seconds * R), int((len(x) - 1) / ratio))) * ratio
    i = pos.astype(int)
    return x[i] + (x[i + 1] - x[i]) * (pos - i)[:, None]


def note(at, inst, m, duration, g, pan=0, short=None):
    if short is None:
        short = duration * B < 0.32
    choices = sorted(banks[inst, short], key=lambda v: abs(m - v[0]))
    k, p = choices[
        int(len(choices) > 1 and abs(m - choices[1][0]) <= 2 and rng.random() < 0.33)
    ]
    length = duration * B
    y = shifted(p, 2 ** ((m - k + rng.normal(0, 0.026)) / 12), length + 0.15)
    t = np.arange(len(y)) / R
    env = np.minimum(1, t / 0.004) * np.exp(
        -np.maximum(t - length, 0) / (0.033 if short else 0.045)
    )
    env *= np.minimum(1, (len(y) / R - t) / 0.022)
    if not short:
        env *= 1 + 0.13 * np.sin(pi * np.minimum(t / length, 1))
    put(
        max(0, at + rng.normal(0, 0.007) / B - 0.006 / B),
        y * env[:, None],
        g * rng.uniform(0.93, 1.06),
        pan,
        0.31,
    )


def hit(at, name, g, rate=1, pan=0, tail=1.8, room=0.29):
    y = shifted(drums[name], rate * rng.uniform(0.985, 1.015), tail)
    y *= np.minimum(1, np.arange(len(y), 0, -1) / (0.07 * R))[:, None]
    put(at, y, g, pan, room)


def impact(at, g=1):
    hit(at, "bdrum_muted_fff_1", g * 0.86, 0.92, room=0.12)
    hit(at, "EthnicLargeMallet_hit_ff_1", g * 0.64, 0.72, -0.15)
    t = np.arange(R) / R
    # Sub drop and a short beater transient reinforce the acoustic downbeat.
    p = 2 * pi * (47 * t + 2.4 * (1 - np.exp(-t * 45)))
    put(
        at,
        (np.sin(p) + 0.27 * np.sin(2 * p)) * np.exp(-t * 10) * np.minimum(1, t * 900),
        g * 1.55,
        room=0.03,
    )


def snare(at, g):
    # A field line, with separate hits, tuning and arrival times.
    for j, (pan, rate) in enumerate([(-0.54, 0.95), (0.53, 1.06), (0, 0.82)]):
        name = (
            rng.choice(["snare3_f_1", "snare3_f_2", "snare3_fff_1"])
            if j < 2
            else rng.choice(["snare1_ff_1", "snare1_ff_2"])
        )
        hit(
            max(0, at + (j * 0.008 + rng.uniform(-0.005, 0.005)) / B),
            name,
            g * [0.37, 0.37, 0.64][j],
            rate,
            pan,
            0.68,
            0.47,
        )


def crash(at, g=1):
    hit(at, "crash_hit_ff_loose", g * 0.23, 0.95, 0.25, 3)
    hit(at, "susp_hit_hardmall_f", g * 0.17, 1.04, -0.38, 3)


def rise(end, beats, g):
    y = read(drums["susp_hit_hardmall_fff"])[: round(beats * B * R)][::-1].copy()
    y *= np.linspace(0, 1, len(y))[:, None] ** 2
    put(end - len(y) / (B * R), y, g, -0.15, 0.38)


def bass(at, m, d, g):
    t = np.arange(int(R * (d * B + 0.09))) / R
    p = 2 * pi * 440 * 2 ** ((m - 69) / 12) * t
    y = np.tanh(
        1.4 * np.sin(p)
        + 0.62 * np.sin(2 * p)
        + 0.35 * np.sin(3 * p)
        + 0.21 * np.sin(5 * p)
    )
    put(
        at,
        y * np.minimum(1, t * 115) * np.exp(-np.maximum(t - d * B, 0) * 48),
        g,
        room=0.02,
    )


# Root, third, fifth. The string desks trade a sixteenth-note figure
# around a pedal tone while the brass plays longer, syncopated phrases.
D = (38, 41, 45)
Bb = (34, 38, 41)
C = (36, 40, 43)
A7 = (33, 37, 40)
G = (31, 34, 38)
F = (29, 33, 36)
DM = (38, 42, 45)


def drive(t, ch, g=1, light=False):
    r, a, b = ch
    for j, k in enumerate([r, b, r, a, r, b, r + 12, b, r, b, a, b, r + 12, b, a, b]):
        if light and j % 2:
            continue
        v = [1, 0.46, 0.68, 0.45, 0.85, 0.52, 1, 0.55][j % 8] * g
        note(t + j / 4, "cello", k, 0.23, 0.39 * v, 0.26)
        if not light or j % 4 == 2:
            note(t + j / 4, "viola", k + 12, 0.20, 0.24 * v, -0.16)
        if not light and j % 2 == 0:
            note(t + j / 4, "violin", k + 24, 0.32, 0.18 * v, -0.55)
    for off, d in [(0, 1.32), (1.5, 0.4), (2, 1.23), (3.5, 0.42)]:
        bass(t + off, r, d, 0.62 * g)
    for k in [a, b]:
        note(t, "violin", k + 24, 3.82, 0.12 * g, -0.48)


def low(t, ch, d, g):
    r, a, b = ch
    note(t, "tuba", r, d, 0.38 * g, 0.09)
    note(t, "bone", r + 12, d, 0.52 * g, 0.3)
    note(t, "bone", b, d, 0.39 * g, 0.13)
    note(t, "horn", a + 12, d, 0.28 * g, -0.32)


def lead(t, m, d, g=1, bright=True):
    note(t, "horn", m - 12, d, 0.88 * g, -0.18)
    note(t, "trumpet", m, d, (0.47 if bright else 0.17) * g, 0.16)
    if bright:
        note(t, "violin", m, d, 0.23 * g, -0.42)
    else:
        note(t, "bone", m - 24, d, 0.29 * g, 0.28)


def fill(t, g=1):
    for j in range(6):
        snare(t + j / 6, g * (0.22 + 0.09 * j))
    for j in range(4):
        hit(
            t + j * 0.25,
            "tenor_ff_" + str(1 + j % 3),
            0.58 * g,
            1.22 - j * 0.16,
            0.48 - j * 0.32,
        )


def rhythm(t, j, g=1, half=False):
    for off in [0, 1.5, 2.75] if half else [0, 1.5, 2, 3.5]:
        impact(t + off, g * (1 if not off else 0.65))
    for off in [2] if half else [1, 3]:
        snare(t + off, g)
    for off in [0.75, 1.25, 3.5] if half else [0.75, 1.75, 2.5, 2.75]:
        snare(t + off, 0.18 * g)
    if j % 4 == 3:
        fill(t + 3, g)
    elif j % 2:
        hit(t + 3.25, "tenor_ff_2", 0.45 * g, 0.72, 0.31)
    if not j % 4:
        crash(t, g)


def finish(name, loop=False, target=-14):
    # Short, broad early reflections and a diffuse stereo hall. Fold the
    # complete tails across the bar line before dynamics processing.
    y = out.copy()
    for i in range(2):
        t = np.arange(int(1.95 * R)) / R
        ir = rng.normal(size=len(t)) * np.exp(-4.2 * t) * np.minimum(1, t / 0.055)
        ir /= np.linalg.norm(ir)
        for delay, g in [(0.022, 0.42), (0.041, 0.28), (0.072, 0.23), (0.109, 0.16)]:
            ir[round((delay + i * 0.006) * R)] += g
        wet = signal.oaconvolve(send[:, i], ir.astype("f"))[: len(y)]
        y[:, i] += filt(filt(wet, 135), 6700, "lowpass")
    y = filt(y, 32)
    if loop:
        y[: len(y) - N] += y[N:]
        y = np.concatenate([y[N - R : N], y[:N], y[:R]])
    else:
        y = y[:N]
        y[-int(0.34 * R) :] *= np.linspace(1, 0, int(0.34 * R))[:, None]
        y[:240] *= np.linspace(0, 1, 240)[:, None]
    y /= np.sqrt(np.mean(y * y)) * 6
    y = Pedalboard(
        [Compressor(threshold_db=-14, ratio=2.3, attack_ms=24, release_ms=110)]
    )(y.T, R).T
    meter = loud.Meter(R)
    for _ in range(2):
        y *= 10 ** ((target - meter.integrated_loudness(y)) / 20)
        # Linked stereo lookahead, without makeup gain. Smooth attenuation
        # over 24 ms so sharp brass and snare peaks stay below the MP3 ceiling.
        peak = ndimage.maximum_filter1d(abs(y).max(axis=1), int(0.06 * R))
        gain = np.minimum(1, 0.79 / np.maximum(peak, 0.001))
        y *= ndimage.uniform_filter1d(gain, int(0.024 * R))[:, None]
    if loop:
        y = y[R : R + N]
        # Meet at zero over two milliseconds to avoid a click on repeat.
        ramp = np.sin(np.linspace(0, np.pi / 2, R // 500))[:, None] ** 2
        y[: len(ramp)] *= ramp
        y[-len(ramp) :] *= ramp[::-1]
    print(
        name,
        len(y) / R,
        round(meter.integrated_loudness(y), 1),
        round(abs(y).max(), 3),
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


# Four-bar signature, answering phrase, half-time middle and full reprise.
hook = [
    [(0, 74, 1.29), (1.5, 69, 0.32), (2, 74, 0.36), (2.75, 77, 1.08)],
    [(0, 77, 0.62), (0.75, 76, 0.37), (1.5, 74, 1.66), (3.5, 70, 0.32)],
    [(0, 72, 0.88), (1, 67, 0.34), (1.5, 72, 0.39), (2, 76, 0.6), (2.75, 79, 1.05)],
    [(0, 76, 1.35), (1.5, 73, 0.4), (2, 69, 1.25), (3.5, 73, 0.32)],
    [(0, 74, 1.3), (1.5, 69, 0.31), (2, 74, 0.35), (2.75, 81, 1.1)],
    [(0, 82, 0.66), (0.75, 81, 0.39), (1.5, 77, 1.53), (3.25, 74, 0.4)],
    [(0, 79, 1.21), (1.5, 76, 0.33), (2, 72, 0.65), (2.75, 76, 0.88)],
    [(0, 73, 0.43), (0.75, 76, 0.44), (1.5, 81, 1.37), (3, 76, 0.33), (3.5, 73, 0.32)],
]
bridge = [
    [(0, 74, 2.63), (3, 70, 0.67)],
    [(0, 69, 2.84)],
    [(0, 67, 0.68), (0.75, 70, 1.2), (2, 74, 1.74)],
    [(0, 73, 2.58), (3, 69, 0.66)],
    [(0, 70, 1.32), (1.5, 74, 2.16)],
    [(0, 72, 1.23), (1.5, 76, 2.13)],
    [(0, 77, 1.29), (1.5, 79, 0.39), (2, 81, 1.7)],
    [(0, 76, 0.45), (0.75, 76, 0.44), (1.5, 73, 1.01), (3, 69, 0.38), (3.5, 73, 0.3)],
]


def theme():
    start(128, 96)
    chords = [
        D,
        Bb,
        C,
        A7,
        D,
        Bb,
        C,
        A7,
        Bb,
        F,
        G,
        A7,
        Bb,
        C,
        D,
        A7,
        D,
        Bb,
        C,
        A7,
        D,
        Bb,
        C,
        A7,
    ]
    for j, (ch, phrase) in enumerate(zip(chords, hook + bridge + hook)):
        t = j * 4
        half = 8 <= j < 14
        drive(t, ch, 0.77 if half else 1, half)
        rhythm(t, j, 0.82 if half else 1, half)
        for off, d in (
            [(0, 2.5), (3, 0.41)] if half else [(0, 0.77), (1.5, 0.34), (2.75, 0.42)]
        ):
            low(t + off, ch, d, 0.8 if half else 1)
        for off, m, d in phrase:
            lead(t + off, m, d, 1, not half)
        if j >= 16:
            note(t, "horn", ch[1] + 24, 2.56, 0.34, -0.32)
            note(t, "violin", ch[2] + 36, 3.8, 0.16, -0.55)
            note(t + 3, "bone", ch[2] + 12, 0.44, 0.38, 0.24)
        if j in [3, 7, 13, 15, 23]:
            rise(t + 4, 2, 0.37)
    finish("theme", True)


def clock():
    start(144, 48)
    for j, ch in enumerate([D, D, Bb, C, D, D, G, A7, D, Bb, G, A7]):
        t = 4 * j
        drive(t, ch, 0.84, j < 4)
        for k in [0, 1.5, 3]:
            impact(t + k, 0.72 if not k else 0.36)
        for k in range(8):
            hit(
                t + k / 2,
                "tenor_f_" + str(1 + k % 2),
                0.12 if k % 2 else 0.24,
                0.81 if k % 2 else 1.14,
                (-1) ** k * 0.22,
                0.3,
            )
        if j % 2 == 0:
            low(t, ch, 1.62, 0.62)
        if j >= 4:
            snare(t + 2, 0.48)
        if j >= 8:
            for k in [0, 1.5, 3]:
                note(t + k, "horn", ch[2] + 12, 0.37, 0.37, -0.18)
        if j in [3, 7, 11]:
            rise(t + 4, 1.5, 0.23)
    finish("clock", True, -16)


def stings():
    start(128, 14)
    for t, ch, m, d in [
        (0, D, 74, 0.41),
        (0.75, D, 69, 0.38),
        (1.5, Bb, 77, 0.86),
        (2.5, C, 79, 0.84),
        (3.5, DM, 81, 0.35),
        (4, DM, 86, 5.35),
    ]:
        low(t, ch, d, 1)
        lead(t, m, d)
        impact(t)
        if t >= 4:
            for k in [78, 81]:
                note(t, "trumpet", k, d, 0.33, 0.32)
            note(t, "horn", 66, d, 0.48, -0.3)
        if t in [0, 4]:
            crash(t)
    fill(3, 0.8)
    snare(4, 1)
    rise(4, 1.5, 0.3)
    finish("victory")
    start(128, 6)
    for t, m, d in [(0, 74, 0.41), (0.75, 69, 0.32), (1.5, 74, 1.24)]:
        lead(t, m, d)
        low(t, D, d, 1)
        impact(t)
    snare(0.75, 0.85)
    snare(1.5, 1)
    crash(1.5, 0.78)
    finish("round")
    start(128, 4)
    impact(0, 0.86)
    low(0, D, 0.35, 0.83)
    snare(0, 0.85)
    note(0, "trumpet", 69, 0.22, 0.48, 0.1)
    note(0.32, "trumpet", 74, 0.61, 0.67, 0.1)
    finish("buzz")


def buzzer():
    # Model a vibrating contact striking a metal diaphragm twice per mains cycle.
    # Two resonances and an uneven release give the rasp a physical stop.
    start(120, 3)
    t = np.arange(2 * R) / R
    phase = (
        2
        * pi
        * (60.2 * t + 0.034 * np.sin(2 * pi * 4.8 * t) + 0.21 * (1 - np.exp(-t * 80)))
    )
    contacts = np.maximum(0, np.sin(phase * 2) + 0.19 * np.cos(phase) - 0.36) ** 2
    noise = rng.normal(size=len(t))
    drive = (
        contacts * (1 + 0.18 * noise)
        + 0.18 * np.sin(phase * 2)
        + 0.09 * np.sin(phase * 3)
    )
    env = np.minimum(1, t / 0.004) * np.clip((0.89 - t) / 0.015, 0, 1)
    y = drive * env
    body = sum(
        signal.lfilter(*signal.iirpeak(f, q, fs=R), y) * g
        for f, q, g in [
            (122, 3, 1.4),
            (243, 5, 1.6),
            (366, 5, 1.2),
            (720, 4, 2.6),
            (1070, 5, 2),
            (1840, 3, 1.4),
        ]
    )
    y = filt(np.tanh(3.1 * body), 4200, "lowpass")
    for at in [0, 0.89]:
        u = np.maximum(0, t - at)
        y += (
            (t >= at)
            * np.exp(-u * 48)
            * (0.44 * np.sin(2 * pi * 285 * u) + 0.15 * noise)
        )
    put(0, y, 1, room=0.23)
    finish("strike", target=-12)


if __name__ == "__main__":
    for fn in [stings, buzzer, clock, theme]:
        fn()
