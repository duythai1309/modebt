import json,sys
raw=open("/private/tmp/claude-501/s/623689037273/scratchpad/check.json").read()
d,end=json.JSONDecoder().raw_decode(raw[raw.find("{"):])
from collections import Counter
items=[]
def walk(o):
    if isinstance(o,dict):
        if "code" in o and "severity" in o: items.append(o)
        else:
            for v in o.values(): walk(v)
    elif isinstance(o,list):
        for v in o: walk(v)
walk(d)
print("ok:",d.get("ok"), Counter((i["severity"],i["code"]) for i in items))
seen=set()
for i in items:
    if i["severity"]=="info" and "--info" not in sys.argv: continue
    k=(i["code"],i.get("selector"))
    if k in seen: continue
    seen.add(k)
    print(i["severity"],i["code"],i.get("selector"),i.get("time"),"|",i["message"][:200])
