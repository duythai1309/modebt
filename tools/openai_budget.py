"""OpenAI calls for the Modebt video, with a hard $1 budget ledger (user-approved 2026-12-03)."""
import json, os, sys, time, urllib.request, wave, io, ssl
try:
    import certifi; CTX = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    CTX = ssl.create_default_context(cafile='/etc/ssl/cert.pem')
BUDGET = 1.00
LEDGER = os.path.join(os.path.dirname(__file__), "spend-ledger.json")
# Conservative price assumptions (USD)
TTS_PER_MIN = 0.03      # gpt-4o-mini-tts ≈ $0.015/min audio; doubled for safety
TTS_PER_CHAR = 0.6e-6 * 2  # text input tokens, generous
STT_PER_MIN = 0.006

def key():
    for line in open(os.path.expanduser("~/so-no/.env.local")):
        if line.startswith("OPENAI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"')
    sys.exit("no key")

def ledger():
    return json.load(open(LEDGER)) if os.path.exists(LEDGER) else {"budget": BUDGET, "entries": []}

def spent(l=None):
    return round(sum(e["usd"] for e in (l or ledger())["entries"]), 4)

def record(kind, item, usd, note=""):
    l = ledger(); l["entries"].append({"t": time.strftime("%H:%M:%S"), "kind": kind, "item": item, "usd": round(usd, 4), "note": note})
    json.dump(l, open(LEDGER, "w"), ensure_ascii=False, indent=1)
    return spent(l)

def guard(next_est):
    s = spent()
    if s + next_est > BUDGET:
        print(f"BUDGET STOP: spent ${s:.4f}, next ≈ ${next_est:.4f} would exceed ${BUDGET}"); sys.exit(3)

def post(url, body, headers):
    req = urllib.request.Request(url, data=body, headers={"Authorization": "Bearer " + key(), **headers})
    with urllib.request.urlopen(req, timeout=180, context=CTX) as r:
        return r.read()

def save_wav(data, out):
    # Streamed WAV has a placeholder length in its header: rebuild it from the real PCM size.
    i = data.find(b"data") + 8
    with wave.open(io.BytesIO(data[:i] + b"\0" * 4)) as w0:
        ch, sw, rate = w0.getnchannels(), w0.getsampwidth(), w0.getframerate()
    pcm = data[i:]
    pcm = pcm[: len(pcm) - len(pcm) % (ch * sw)]
    with wave.open(out, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(sw); w.setframerate(rate); w.writeframes(pcm)
    return len(pcm) / (ch * sw * rate)

def tts(text, out, voice, instructions, model="gpt-4o-mini-tts"):
    est_max = len(text) / 12 / 60 * TTS_PER_MIN * 1.5 + len(text) * TTS_PER_CHAR
    guard(est_max)
    data = post("https://api.openai.com/v1/audio/speech",
                json.dumps({"model": model, "voice": voice, "input": text, "instructions": instructions, "response_format": "wav"}).encode(),
                {"Content-Type": "application/json"})
    dur = save_wav(data, out)
    total = record("tts", os.path.basename(out), dur / 60 * TTS_PER_MIN + len(text) * TTS_PER_CHAR, f"{dur:.2f}s voice={voice}")
    return dur, total

def stt(path, language="vi"):
    with wave.open(path) as w:
        dur = w.getnframes() / w.getframerate()
    guard(dur / 60 * STT_PER_MIN)
    b = "----hfb" + str(int(time.time()))
    parts = []
    for k, v in [("model", "whisper-1"), ("language", language), ("response_format", "verbose_json"), ("timestamp_granularities[]", "word")]:
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode() + open(path, "rb").read() + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    data = json.loads(post("https://api.openai.com/v1/audio/transcriptions", b"".join(parts), {"Content-Type": "multipart/form-data; boundary=" + b}))
    total = record("stt", os.path.basename(path), dur / 60 * STT_PER_MIN, f"{dur:.2f}s")
    return data, total
