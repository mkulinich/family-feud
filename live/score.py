"""Edit the single recorded performance into the TV theme and three cues.

All positions are in seconds on the original 120 BPM recording. This is
an offline mix. No network calls or paid generations are made here.
"""

import argparse
import subprocess
from pathlib import Path

import numpy as np
import pyloudnorm as loud
import soundfile as sf
from scipy import ndimage, signal

from sound_design import R, add, edge, filt, kit, norm

HERE = Path(__file__).parent


def sample(t):
    return round(t * R)


def cut(x, start, end):
    return x[sample(start) : sample(end)].copy()


def envelope(length, points):
    t, g = zip(*points)
    return np.interp(np.arange(length) / R, t, g)[:, None]


def stem(folder, name):
    x, sr = sf.read(folder / (name + ".wav"), always_2d=True, dtype="float32")
    if sr != R:
        x = signal.resample_poly(x, R, sr, axis=0)
    return x


def layer(x, at, y, volume, pan=0):
    add(x, at, edge(norm(y), 0.0006, 0.025) * volume * np.sqrt([1 - pan, 1 + pan]))


def backbeat(x, start, bars, strength=1):
    # The original kick transients sit about 24 ms after each grid line.
    # Reinforce the attack above the sub so the two kicks don't cancel.
    kick = filt(kit("Kick_2")[: sample(0.15)], 145, "highpass")
    left = kit("Clap_1", "Big Room")[: sample(0.34)]
    right = kit("Clap_2")[: sample(0.31)]
    snare = kit("Snare_2", "After Party", -1)[: sample(0.34)]
    for i in range(bars * 4):
        at = start + i * 0.5 + 0.023
        layer(x, at, kick, 0.070 * strength)
        if i % 2:
            layer(x, at + 0.001, snare, 0.079 * strength)
            layer(x, at + 0.009, left, 0.074 * strength, -0.74)
            layer(x, at + 0.019, right, 0.069 * strength, 0.74)


def transition(x, at, d):
    t = np.arange(sample(d)) / R / d
    rng = np.random.default_rng(24)
    air = filt(rng.standard_normal((len(t), 2)), [1100, 10200], "bandpass")
    layer(x, at, air * t[:, None] ** 2, 0.045)
    for i in range(16):
        if i < 8 and i % 2:
            continue
        hit = kit("Snare_1", "After Party", i // 3 - 3)[: sample(d / 16)]
        layer(x, at + i * d / 16, hit, 0.016 + 0.004 * i, 0.38 * (-1) ** i)


def mix(folder, dest):
    source, sr = sf.read(HERE / "music/light-it-up-source.mp3", dtype="float32")
    if sr != R:
        raise ValueError("Expected a 48 kHz source")
    drums, bass, other, voice = [
        stem(folder, n) for n in ("drums", "bass", "other", "vocals")
    ]
    if min(map(len, (source, drums, bass, other, voice))) < sample(80):
        raise ValueError("Expected the complete 80-second performance")
    # Keep the full mix for the sung sections. Fold in aligned drum attacks
    # and a little bass saturation for definition on small speakers.
    x = source[: sample(80)].copy()
    attack = envelope(
        len(x),
        [
            (0, 0.18),
            (15.97, 0.18),
            (16, 0.03),
            (31.9, 0.03),
            (32, 0),
            (39.98, 0),
            (40, 0.23),
        ],
    )
    x += drums[: len(x)] * attack
    x += 0.028 * filt(np.tanh(5 * bass[: len(x)]), 110, "highpass")
    x += 0.045 * voice[: len(x)]
    backbeat(x, 0, 8, 0.91)
    backbeat(x, 40, 8, 1.13)
    backbeat(x, 72, 3, 1.10)
    for t in (0, 40, 72, 78):
        layer(x, t + 0.019, kit("Crash", "After Party")[: sample(1.45)], 0.046, -0.12)
    # Give the verse room, pull down the last beat of the build, then
    # return at full level on the first downbeat of the second chorus.
    x *= envelope(
        len(x),
        [
            (0, 1),
            (15.98, 1),
            (16.1, 0.80),
            (31.9, 0.80),
            (32, 0.88),
            (39.22, 0.96),
            (39.48, 0.27),
            (39.98, 0.27),
            (40, 1.08),
            (56, 1.08),
            (72, 1.06),
        ],
    )
    # Replace the repeated third chorus with four bars of audience response.
    # The first two calls leave space for the room. The count leads into
    # the same eight-second ending used when a team wins.
    bridge = cut(drums * 0.63 + bass * 0.75 + other * 0.4, 64, 72)
    bridge *= envelope(
        len(bridge), [(0, 0.77), (3.94, 0.77), (4, 1), (7.48, 1), (7.49, 0.22)]
    )
    response = edge(cut(voice, 2.81, 3.99), 0.025, 0.08)
    for t in (0.81, 2.81):
        add(bridge, t, response * 1.24)
        add(bridge, t + 0.25, response[:, ::-1] * 0.17)
    add(bridge, 5.92, edge(cut(voice, 69.92, 72), 0.02, 0.012) * 1.12)
    backbeat(bridge, 0, 4, 1.23)
    transition(bridge, 4, 3.46)
    theme = np.concatenate(
        (
            edge(cut(x, 0, 56), 0.001, 0.009),
            edge(bridge, 0.004, 0.009),
            edge(cut(x, 72, 80), 0.004, 0.028),
        )
    )
    master(dest, "theme", theme, -11.4)
    master(dest, "victory", edge(cut(x, 72, 80), 0.012, 0.032), -11.8)
    # Use only accompaniment during questions. Wrap the tail into the
    # pickup before the first kick to keep repeated rounds continuous.
    band = drums * 0.76 + bass + filt(other, 5900) * 0.92
    play = cut(band, 16, 32)
    cross = sample(0.018)
    w = np.linspace(0, 1, cross)[:, None]
    play[:cross] = cut(band, 32, 32.018) * (1 - w) + play[:cross] * w
    master(dest, "play", play, -16)
    # Two seconds of instrumental hook, a group answer and a final hit.
    opener = np.zeros((sample(3.25), 2))
    add(opener, 0, edge(cut(band, 40, 42.025), 0.001, 0.025))
    add(opener, 0.81, response * 1.18)
    backbeat(opener, 0, 1)
    add(opener, 2, edge(cut(drums + bass + other, 78, 79.25), 0.003, 0.24))
    layer(opener, 2.023, kit("Crash", "After Party")[: sample(1.19)], 0.057)
    master(dest, "round", opener, -12.7)


def master(dest, name, y, target):
    y = filt(y, 28, "highpass")
    # Keep the bottom octave centered. Let handclaps and backing vocals
    # extend beyond the lead without losing the hook on mono PA systems.
    side = filt(y[:, 0] - y[:, 1], 180, "highpass") * 0.09
    y[:, 0] += side
    y[:, 1] -= side
    y = edge(y, 0.001, 0.006)
    meter = loud.Meter(R)
    for _ in range(3):
        y *= 10 ** ((target - meter.integrated_loudness(y)) / 20)
        peak = ndimage.maximum_filter1d(abs(y).max(axis=1), sample(0.019))
        gain = np.minimum(1, 0.77 / np.maximum(1e-6, peak))
        y *= ndimage.uniform_filter1d(gain, sample(0.008))[:, None]
    path = dest / (name + ".mp3")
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
            "320k",
            "-metadata",
            "title=Light It Up (Show Me!) - " + name,
            str(path),
        ],
        input=y.astype("f").tobytes(),
        check=True,
    )
    decoded, sr = sf.read(path)
    peak = 20 * np.log10(abs(signal.resample_poly(decoded, 4, 1)).max())
    level = meter.integrated_loudness(decoded)
    print(name, len(decoded) / sr, round(level, 1), "LUFS", round(peak, 2), "dBTP")
    if sr != R or len(decoded) != len(y) or peak > -0.5 or abs(level - target) > 0.5:
        raise ValueError("Check the encoded mix")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stems", type=Path)
    parser.add_argument("--out", type=Path, default=HERE / "assets")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    mix(args.stems, args.out)
