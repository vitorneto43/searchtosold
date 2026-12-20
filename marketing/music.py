"""Simple royalty-free music bed made from scratch (sine pads, bass, kick, hi-hat). Output: music.wav"""
import numpy as np, wave
SR, DUR, BPM = 44100, 20.0, 112
t = np.arange(int(SR * DUR)) / SR
beat = 60 / BPM
note = lambda n: 440 * 2 ** ((n - 69) / 12)
chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]  # Am F C G
bar = beat * 4
out = np.zeros_like(t)
for i in range(int(DUR / bar) + 1):
    start, ch = i * bar, chords[i % 4]
    m = (t >= start) & (t < start + bar)
    lt = t[m] - start
    env = np.minimum(1, lt / 0.25) * np.exp(-lt * 0.35)
    pad = sum(np.sin(2 * np.pi * note(n + 12) * t[m]) + 0.3 * np.sin(2 * np.pi * note(n + 24) * t[m]) for n in ch)
    out[m] += 0.07 * pad * env
    out[m] += 0.18 * np.sin(2 * np.pi * note(ch[0] - 12) * t[m]) * np.exp(-(lt % beat) * 3)
    # arpeggio on 8th notes
    for k in range(8):
        s = start + k * beat / 2
        mm = (t >= s) & (t < s + beat / 2)
        n = ch[k % 3] + 24
        out[mm] += 0.06 * np.sin(2 * np.pi * note(n) * t[mm]) * np.exp(-(t[mm] - s) * 9)
for k in range(int(DUR / beat)):
    s = k * beat
    m = (t >= s) & (t < s + 0.25)
    lt = t[m] - s
    if s > 1.0:  # kick enters after the hook
        out[m] += 0.5 * np.sin(2 * np.pi * (50 + 90 * np.exp(-lt * 30)) * lt) * np.exp(-lt * 14)
    h = (t >= s + beat / 2) & (t < s + beat / 2 + 0.05)
    out[h] += 0.05 * np.random.default_rng(k).standard_normal(h.sum()) * np.exp(-(t[h] - s - beat / 2) * 80)
# riser into the CTA, impact at 16 s
m = (t > 14.6) & (t < 16)
out[m] += 0.08 * np.random.default_rng(1).standard_normal(m.sum()) * ((t[m] - 14.6) / 1.4) ** 2
m = (t >= 16) & (t < 17.5)
lt = t[m] - 16
out[m] += 0.6 * np.sin(2 * np.pi * (40 + 60 * np.exp(-lt * 10)) * lt) * np.exp(-lt * 4)
out *= np.minimum(1, t / 0.3) * np.minimum(1, (DUR - t) / 1.2)
out = np.tanh(out * 1.4) * 0.8
with wave.open("music.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((out * 32767).astype(np.int16).tobytes())
