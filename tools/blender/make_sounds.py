"""Synthesised sounds for the Unreal game (no third-party audio): Blender's Python has numpy.
  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/make_sounds.py
Writes 44.1 kHz mono WAVs to tools/blender/out/sounds/. Loops are whole numbers of cycles so they repeat seamlessly."""
import os, wave
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'sounds'); os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(3)
def t_(sec): return np.arange(int(SR * sec)) / SR
def save(name, x, peak=0.85):
    x = x / (np.abs(x).max() + 1e-9) * peak
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
    print('BR sound', name, round(len(x) / SR, 2), 's')
def lowpass(x, cut):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[f > cut] *= np.exp(-(f[f > cut] - cut) / (cut * 0.3)); return np.fft.irfft(X, len(x))
def env(n, a, d):  # attack / exponential decay envelope
    t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)

# auto rickshaw two-stroke: 30 firing pulses a second through an exhaust resonance, with a little jitter
t = t_(2.0); fire = 30.0
ph = (t * fire) % 1.0
pulse = np.exp(-ph * 18) * (1 + 0.15 * np.sin(2 * np.pi * 3 * t))
eng = pulse * np.sin(2 * np.pi * 160 * ph / fire * fire) + 0.6 * pulse
eng = eng + 0.25 * lowpass(R.standard_normal(len(t)), 900) * pulse
eng = lowpass(eng, 1800) + 0.5 * np.sin(2 * np.pi * fire * t) + 0.25 * np.sin(2 * np.pi * 2 * fire * t)
save('engine_loop', eng, 0.7)

# the auto's horn: two short nasal blasts
def horn(f1, f2, dur):
    t = t_(dur); s = np.sign(np.sin(2 * np.pi * f1 * t)) * 0.6 + np.sin(2 * np.pi * f2 * t) * 0.5
    return lowpass(s, 2600) * np.minimum(1, t / 0.01) * np.minimum(1, (dur - t) / 0.03)
save('horn', np.concatenate([horn(392, 784, 0.22), np.zeros(int(SR * 0.07)), horn(392, 784, 0.36)]))
save('car_horn', horn(415, 523, 0.45) + horn(523, 659, 0.45))

# city ambience: traffic rumble, tyre hiss, distant horns and a bus brake now and then (20 s loop)
n = SR * 20; t = np.arange(n) / SR
amb = lowpass(R.standard_normal(n), 220) * 1.4 + lowpass(R.standard_normal(n), 2500) * 0.25
amb *= 1 + 0.3 * np.sin(2 * np.pi * t / 20) + 0.2 * np.sin(2 * np.pi * 3 * t / 20)
for k in range(9):
    at = int(R.uniform(0.5, 18.5) * SR); f = R.choice([392, 415, 466, 523, 587]); d = R.uniform(0.15, 0.5)
    h = horn(f, f * 1.26, d) * R.uniform(0.08, 0.2); amb[at:at + len(h)] += h[: n - at]
save('city_ambience', amb, 0.5)

# crash: body thud plus metal clank (inharmonic partials)
t = t_(1.2)
crash = np.sin(2 * np.pi * 55 * t) * env(len(t), 0.002, 0.18) * 1.2 + lowpass(R.standard_normal(len(t)), 3000) * env(len(t), 0.001, 0.09)
for f, d in ((830, 0.35), (1270, 0.28), (1905, 0.22), (2690, 0.15)): crash += 0.25 * np.sin(2 * np.pi * f * t) * env(len(t), 0.001, d)
save('crash', crash)

# knockdown: a soft heavy thud
t = t_(0.5)
save('knock', np.sin(2 * np.pi * 70 * t) * env(len(t), 0.003, 0.08) + 0.4 * lowpass(R.standard_normal(len(t)), 600) * env(len(t), 0.002, 0.05))

# metro: steady rumble and wheel clicks over rail joints (4 s loop, 2 clicks a second)
t = t_(4.0)
met = lowpass(R.standard_normal(len(t)), 160) * 1.2 + 0.3 * np.sin(2 * np.pi * 50 * t)
for k in range(8):
    for off in (0.0, 0.11):
        at = int((k * 0.5 + off) * SR); c = np.sin(2 * np.pi * 320 * t_(0.06)) * env(int(SR * 0.06), 0.001, 0.015)
        met[at:at + len(c)] += 0.8 * c[: len(met) - at]
save('metro_loop', met, 0.6)

# race chimes
def tone(f, d, v=1.0): t = t_(d); return v * (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * env(len(t), 0.005, d * 0.5)
save('race_go', np.concatenate([tone(523, 0.15), tone(659, 0.15), tone(784, 0.35)]))
save('race_finish', np.concatenate([tone(523, 0.14), tone(659, 0.14), tone(784, 0.14), tone(1047, 0.6)]))
