import json, re, unicodedata, difflib
lines={l["id"]:l["text"] for l in json.load(open("lines.json"))}
st=json.load(open("stt.json")); plan={p["id"]:p for p in json.load(open("plan.json"))}
def strip(s):
    s=unicodedata.normalize("NFD",s.lower()); s="".join(c for c in s if unicodedata.category(c)!="Mn")
    return re.sub(r"[^a-z0-9đ]","",s.replace("đ","d"))
DISPLAY=[("tám mươi lăm nghìn","85.000đ"),("một triệu bốn trăm năm mươi nghìn","1.450.000đ"),
         ("tomorrow chấm i o chấm v n","tomorrow.io.vn"),("lịch thu trả","Lịch thu – trả")]
MAXW=10
groups=[]
for sid,text in lines.items():
    toks=text.split()
    words=st[sid]["words"]; ws=[strip(w["word"]) for w in words]; ts=[strip(t) for t in toks]
    tt=[None]*len(toks)
    sm=difflib.SequenceMatcher(a=ts,b=ws,autojunk=False)
    for a,b,n in sm.get_matching_blocks():
        for k in range(n): tt[a+k]=(words[b+k]["start"],words[b+k]["end"])
    # interpolate gaps
    vd=st[sid]["dur"]; first=words[0]["start"] if words else 0; last=words[-1]["end"] if words else vd
    i=0
    while i<len(tt):
        if tt[i] is None:
            j=i
            while j<len(tt) and tt[j] is None: j+=1
            s0=tt[i-1][1] if i>0 else first; s1=tt[j][0] if j<len(tt) else last
            n=j-i
            for k in range(n): tt[i+k]=(s0+(s1-s0)*k/n, s0+(s1-s0)*(k+1)/n)
            i=j
        else: i+=1
    # merge display phrases into single tokens
    for x,y in DISPLAY:
        xs=x.split()
        k=0
        while k<=len(toks)-len(xs):
            seg=[re.sub(r"[,.:;!?“”]","",t) for t in toks[k:k+len(xs)]]
            if [w.lower() for w in seg]==xs:
                tail=re.search(r"[,.:;!?”]*$",toks[k+len(xs)-1]).group(0)
                toks[k:k+len(xs)]=[y+tail]; tt[k:k+len(xs)]=[(tt[k][0],tt[k+len(xs)-1][1])]
            k+=1
    # split into sentences/clauses at punctuation, then balance long clauses
    clauses=[]; cur=[]
    for k,t in enumerate(toks):
        cur.append(k)
        if re.search(r"[,.:;!?”]$",t): clauses.append(cur); cur=[]
    if cur: clauses.append(cur)
    for c in clauses:
        n=len(c); parts=max(1,-(-n//MAXW)); size=-(-n//parts)
        for i in range(0,n,size):
            seg=c[i:i+size]
            a=tt[seg[0]][0]; b=tt[seg[-1]][1]
            txt=" ".join(toks[k] for k in seg).replace("“","").replace("”","").strip()
            groups.append({"sid":sid,"text":txt.rstrip(",;:"),"start":round(plan[sid]["vstart"]+a,2),"end":round(plan[sid]["vstart"]+b,2)})
# merge tiny groups, ensure min display & no overlap
out=[]
for g in groups:
    if out and out[-1]["sid"]==g["sid"] and len(g["text"].split())<=2 and len(out[-1]["text"].split())<=4 and not out[-1]["text"].endswith("."):
        out[-1]["text"]+=" "+g["text"]; out[-1]["end"]=g["end"]; continue
    out.append(g)
for i,g in enumerate(out):
    g["start"]=round(max(0.15,g["start"]-0.08),2)
    nxt=out[i+1]["start"]-0.02 if i+1<len(out) else g["end"]+0.6
    g["end"]=round(min(max(g["end"]+0.25,g["start"]+0.9),nxt),2)
json.dump(out,open("captions.json","w"),ensure_ascii=False,indent=1)
for g in out: print(f'{g["start"]:7.2f}-{g["end"]:7.2f} {g["sid"]} {g["text"]}')
# SRT
def ts(x): h=int(x//3600); m=int(x%3600//60); s=x%60; return f"{h:02}:{m:02}:{int(s):02},{int(round((s%1)*1000)):03}"
open("../modebt-intro.srt","w").write("\n".join(f"{i+1}\n{ts(g['start'])} --> {ts(g['end'])}\n{g['text']}\n" for i,g in enumerate(out)))
