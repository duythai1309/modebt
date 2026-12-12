import sys, json, time, wave; sys.path.insert(0,'.')
import openai_budget as ob
def check(p):
    with wave.open(p) as w: dur=w.getnframes()/w.getframerate()
    ob.guard(dur/60*ob.STT_PER_MIN)
    b="----x"+str(time.time_ns())
    parts=[f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k,v in [("model","gpt-4o-transcribe"),("language","vi")]]
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode()+open(p,"rb").read()+b"\r\n"); parts.append(f"--{b}--\r\n".encode())
    r=json.loads(ob.post("https://api.openai.com/v1/audio/transcriptions",b"".join(parts),{"Content-Type":"multipart/form-data; boundary="+b}))
    ob.record("stt",p.split('/')[-1]+" check",dur/60*ob.STT_PER_MIN)
    return r["text"]
