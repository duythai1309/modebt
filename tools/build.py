"""Generate the Modebt intro HyperFrames project (index.html + compositions/*.html).

Timing comes from plan.json (voice lengths) and captions.json (word timings), so beats
land on the words they illustrate. Screen coordinates come from boxes.json (Playwright).
"""
import json, os, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.dirname(os.path.abspath(__file__))
plan = {p["id"]: p for p in json.load(open(f"{T}/plan.json"))}
caps = json.load(open(f"{T}/captions.json"))
BOX = json.load(open(f"{T}/boxes.json"))
TOTAL = round(sum(p["dur"] for p in plan.values()), 2)

PLUM, MAG, PINK, PAPER, INK = "#2e1a2c", "#a50064", "#fdf0f7", "#f7f1ea", "#24161f"


def beat(sid, prefix, offset=0.0):
    """Local time (scene clock) at which the caption starting with `prefix` begins."""
    for g in caps:
        i = g["text"].lower().find(prefix.lower())
        if g["sid"] == sid and i >= 0:
            t = g["start"] + (g["end"] - g["start"]) * i / max(1, len(g["text"]))
            return round(t - plan[sid]["start"] + offset, 2)
    raise KeyError(f"{sid}: {prefix}")


def center(name, label):
    x, y, w, h = BOX[name][label]
    return x + w / 2, y + h / 2


FONTS = """
@font-face{font-family:'Momo Trust Sans';src:url('assets/fonts/momo-trust-sans-400.ttf');font-weight:400}
@font-face{font-family:'Momo Trust Sans';src:url('assets/fonts/momo-trust-sans-600.ttf');font-weight:600}
@font-face{font-family:'Momo Trust Sans';src:url('assets/fonts/momo-trust-sans-800.ttf');font-weight:800}
"""

COMMON = FONTS + f"""
#root{{position:absolute;inset:0;overflow:hidden;font-family:'Momo Trust Sans',sans-serif;color:{INK}}}
.bg{{position:absolute;inset:0}}
.title{{position:absolute;left:120px;top:84px;font-weight:800;font-size:72px;line-height:1.08;letter-spacing:-0.02em;white-space:nowrap}}
.title .acc{{color:{MAG}}}
.dark .title{{color:#fff}} .dark .title .acc{{color:#f28dbe}}
.kicker{{position:absolute;left:122px;top:52px;font-weight:600;font-size:26px;letter-spacing:.08em;text-transform:uppercase;color:{MAG}}}
.dark .kicker{{color:#f28dbe}}
.phone{{position:absolute;width:384px;height:803px;border-radius:58px;background:#17101b;padding:12px;box-shadow:0 40px 80px rgba(46,26,44,.28),0 0 0 2px rgba(255,255,255,.06) inset}}
.screen{{position:relative;width:360px;height:779px;border-radius:46px;overflow:hidden;background:#f6f4f1}}
.cam{{position:absolute;left:0;top:0;transform-origin:0 0}}
.cam img{{position:absolute;left:0;top:0;display:block}}
.win{{position:absolute;border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 40px 90px rgba(20,8,18,.35)}}
.win .bar{{height:40px;background:#efe9ee;display:flex;align-items:center;gap:8px;padding:0 16px}}
.win .bar i{{width:12px;height:12px;border-radius:50%;background:#d9cdd6;display:block}}
.win .url{{margin-left:18px;flex:1;max-width:440px;height:26px;border-radius:13px;background:#fff;font-size:20px;font-weight:600;color:#6b5560;display:flex;align-items:center;padding:0 14px}}
.win .view{{position:relative;overflow:hidden}}
.ring{{position:absolute;border:5px solid {MAG};border-radius:16px;opacity:0;box-shadow:0 0 0 6px rgba(165,0,100,.15)}}
.cursor{{position:absolute;left:0;top:0;width:60px;height:60px;opacity:0;z-index:50}}
.cursor svg{{width:60px;height:60px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.3))}}
.ripple{{position:absolute;width:90px;height:90px;margin:-45px 0 0 -45px;border-radius:50%;border:4px solid {MAG};opacity:0;z-index:49}}
.chip{{position:absolute;display:inline-flex;align-items:center;gap:12px;padding:14px 24px;border-radius:999px;font-weight:600;font-size:30px;white-space:nowrap;background:#fff;box-shadow:0 14px 30px rgba(46,26,44,.14)}}
.callout{{position:absolute;background:#fff;border-radius:22px;padding:20px 28px;box-shadow:0 20px 44px rgba(46,26,44,.18);white-space:nowrap}}
.callout small{{display:block;font-size:28px;font-weight:600;color:#7a6470;margin-bottom:6px}}
.callout b{{display:block;font-size:40px;font-weight:800;color:{INK}}}
.callout b.green{{color:#1d7a3a}} .callout b.blue{{color:#1d4ed8}}
"""

CURSOR_SVG = ('<svg viewBox="0 0 24 24"><path d="M4 2.5 19.5 13l-7 1.4 4 7.1-3.2 1.8-4-7.2L4 21Z" '
              'fill="#fff" stroke="#1d1020" stroke-width="1.6" stroke-linejoin="round"/></svg>')


class Scene:
    def __init__(self, sid, cls=""):
        self.sid, self.cls = sid, cls
        self.css, self.html, self.js = [], [], []
        self.ids = set()

    def add(self, markup):
        self.html.append(markup)

    def tw(self, line):
        self.js.append(line)

    def fromto(self, sel, frm, to, t):
        self.js.append(("FT", sel, frm, dict(to), round(float(t), 3)))

    def set(self, sel, props, t):
        self.js.append(f"tl.set({json.dumps(sel)},{json.dumps(props)},{t});")

    # entrances that are not "fade + slide up"
    def wipe(self, sel, t, dur=0.55):
        self.fromto(sel, {"clipPath": "inset(0% 100% 0% 0%)", "opacity": 1},
                    {"clipPath": "inset(0% 0% 0% 0%)", "opacity": 1, "duration": dur, "ease": "power3.out"}, t)

    def pop(self, sel, t, dur=0.45, s0=0.6):
        self.fromto(sel, {"scale": s0, "opacity": 0}, {"scale": 1, "opacity": 1, "duration": dur, "ease": "back.out(1.8)"}, t)

    def out(self, sel, t, dur=0.25):
        self.fromto(sel, {"opacity": 1}, {"opacity": 0, "duration": dur, "ease": "power2.in"}, t)

    def render_js(self):
        first = {}
        for j in self.js:
            if isinstance(j, tuple):
                first[j[1]] = min(first.get(j[1], 1e9), j[4])
        out, done = [], set()
        for j in sorted([j for j in self.js if isinstance(j, tuple)], key=lambda j: j[4]):
            pass
        for j in self.js:
            if not isinstance(j, tuple):
                out.append(j); continue
            _, sel, frm, to, t = j
            to = dict(to, immediateRender=False)
            done.add(sel)
            out.append(f"tl.fromTo({json.dumps(sel)},{json.dumps(frm)},{json.dumps(to)},{t});")
        return out

    def write(self):
        sid = self.sid
        doc = f"""<template>
  <style>{COMMON}{''.join(self.css)}</style>
  <div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080"><div class="{self.cls}" style="position:absolute;inset:0">
{chr(10).join(self.html)}
  </div></div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
    {chr(10).join('    ' + j for j in self.render_js())}
    tl.set({{}}, {{}}, {plan[sid]['dur']});
    window.__timelines["{sid}"] = tl;
  </script>
</template>
"""
        open(f"{ROOT}/compositions/{sid}.html", "w").write(doc)


class Cam:
    """A viewport (vw x vh) showing an image of natural CSS size (nw x nh)."""

    def __init__(self, sc, cid, vw, vh, nw, nh):
        self.sc, self.cid, self.vw, self.vh, self.nw, self.nh = sc, cid, vw, vh, nw, nh
        self.k = vw / nw
        self.state = (0.0, 0.0, 1.0)
        sc.set(f"#{cid}", {"x": 0, "y": 0, "scale": 1}, 0)

    def solve(self, cx=None, cy=None, z=1.0):
        k, vw, vh = self.k, self.vw, self.vh
        if cx is None:
            cx, cy = self.nw / 2, self.nh / 2 if self.nh * k <= vh else vh / (2 * k)
        x = vw / 2 - cx * k * z
        y = vh / 2 - cy * k * z
        x = min(0, max(vw - self.nw * k * z, x))
        y = min(0, max(vh - self.nh * k * z, y)) if self.nh * k * z > vh else (vh - self.nh * k * z) / 2
        return (round(x, 1), round(y, 1), z)

    def move(self, t, cx=None, cy=None, z=1.0, dur=0.55, ease="power3.inOut"):
        to = self.solve(cx, cy, z)
        x0, y0, z0 = self.state
        self.sc.fromto(f"#{self.cid}", {"x": x0, "y": y0, "scale": z0},
                       {"x": to[0], "y": to[1], "scale": to[2], "duration": dur, "ease": ease}, t)
        self.state = to

    def jump(self, t, cx=None, cy=None, z=1.0):
        self.state = self.solve(cx, cy, z)
        x, y, z = self.state
        self.sc.set(f"#{self.cid}", {"x": x, "y": y, "scale": z}, t)

    def pt(self, px, py, state=None):
        """Viewport coords of an image point under a camera state."""
        x, y, z = state or self.state
        return x + px * self.k * z, y + py * self.k * z


HIDDEN = {"s03-ph", "s03-br", "s10-ph", "s06-br", "s10-br"}


def phone(sc, pid, left, top, shots, nw=390, nh=844, scale=1.0, extra=""):
    """shots: list of (img_id, src, natural_height)."""
    imgs = "".join(
        f'<img id="{i}" src="assets/shots/{s}" style="width:{nw*360/390:.1f}px;height:{h*360/390:.1f}px;opacity:{1 if n==0 else 0}" />'
        for n, (i, s, h) in enumerate(shots))
    sc.add(f'''    <div class="phone" id="{pid}" style="opacity:{0 if pid in HIDDEN else 1};left:{left}px;top:{top}px;transform:scale({scale});transform-origin:0 0">
      <div class="screen"><div class="cam" id="{pid}-cam">{imgs}{extra}</div></div>
    </div>''')
    return Cam(sc, f"{pid}-cam", 360, 779, 390, max(h for _, _, h in shots))


def browser(sc, bid, left, top, width, shots, url="tomorrow.io.vn/so", extra=""):
    vh = width * 900 / 1440
    imgs = "".join(
        f'<img id="{i}" src="assets/shots/{s}" style="width:{width}px;height:{vh:.1f}px;opacity:{1 if n==0 else 0}" />'
        for n, (i, s) in enumerate(shots))
    sc.add(f'''    <div class="win" id="{bid}" style="opacity:{0 if bid in HIDDEN else 1};left:{left}px;top:{top}px;width:{width}px">
      <div class="bar"><i></i><i></i><i></i><div class="url" id="{bid}-url" data-layout-ignore>{url}</div></div>
      <div class="view" style="width:{width}px;height:{vh:.1f}px"><div class="cam" id="{bid}-cam">{imgs}{extra}</div></div>
    </div>''')
    return Cam(sc, f"{bid}-cam", width, vh, 1440, 900)


def swap(sc, a, b, t, dur=0.3):
    sc.fromto(f"#{b}", {"opacity": 0}, {"opacity": 1, "duration": dur, "ease": "power1.inOut"}, t)
    sc.fromto(f"#{a}", {"opacity": 1}, {"opacity": 0, "duration": 0.01}, t + dur)


def cursor(sc, cid, path):
    """path: list of (t, x, y, click?) in scene coords; cursor enters from off-screen."""
    sc.add(f'    <div class="cursor" id="{cid}">{CURSOR_SVG}</div><div class="ripple" id="{cid}-rip"></div>')
    t0, x0, y0, _ = path[0]
    sc.fromto(f"#{cid}", {"x": x0 + 420, "y": y0 + 260, "opacity": 0},
              {"x": x0, "y": y0, "opacity": 1, "duration": 0.5, "ease": "power3.out"}, round(t0 - 0.5, 2))
    px, py = x0, y0
    for t, x, y, click in path:
        if (x, y) != (px, py):
            sc.fromto(f"#{cid}", {"x": px, "y": py}, {"x": x, "y": y, "duration": 0.5, "ease": "power3.inOut"}, round(t - 0.5, 2))
        if click:
            sc.fromto(f"#{cid} svg", {"scale": 1}, {"scale": 0.82, "duration": 0.08, "yoyo": True, "repeat": 1}, t)
            sc.fromto(f"#{cid}-rip", {"x": x + 6, "y": y + 6, "scale": 0.3, "opacity": 0.9},
                      {"scale": 1.2, "opacity": 0, "duration": 0.45, "ease": "power2.out"}, t)
        px, py = x, y
    last = path[-1][0]
    sc.fromto(f"#{cid}", {"opacity": 1}, {"opacity": 0, "duration": 0.3}, round(last + 0.7, 2))


def ring(sc, rid, parent_html_list, x, y, w, h, t, until=None, pad=10):
    parent_html_list.append(
        f'<div class="ring" id="{rid}" style="left:{x-pad}px;top:{y-pad}px;width:{w+2*pad}px;height:{h+2*pad}px"></div>')
    sc.fromto(f"#{rid}", {"opacity": 0, "scale": 1.25}, {"opacity": 1, "scale": 1, "duration": 0.35, "ease": "back.out(2)"}, t)
    if until:
        sc.out(f"#{rid}", until)


def title(sc, tid, text, acc, t=0.15, kicker=None):
    body = html.escape(text).replace(html.escape(acc), f'<span class="acc">{html.escape(acc)}</span>') if acc else html.escape(text)
    if kicker:
        sc.add(f'    <div class="kicker" id="{tid}-k" style="opacity:0">{kicker}</div>')
        sc.wipe(f"#{tid}-k", t)
    sc.add(f'    <div class="title" id="{tid}" style="opacity:0">{body}</div>')
    sc.wipe(f"#{tid}", t + 0.1, 0.6)


# ---------------------------------------------------------------- scenes
def s01():
    sc = Scene("s01")
    sc.css.append(f"""#s01-bg{{background:{PAPER}}}
#s01-art{{position:absolute;left:40px;top:150px;width:1080px}}
#s01-clock{{position:absolute;left:1180px;top:170px;font-weight:800;font-size:210px;line-height:1;color:{MAG};letter-spacing:-0.04em}}
#s01-shop{{position:absolute;left:1188px;top:400px;font-weight:800;font-size:64px;color:{PLUM}}}
#s01-sub{{position:absolute;left:1190px;top:485px;font-weight:600;font-size:32px;color:#7a6470}}
#s01-bubble{{position:absolute;left:1150px;top:600px;background:#fff;border-radius:34px;padding:30px 40px;font-size:44px;font-weight:600;line-height:1.25;box-shadow:0 24px 50px rgba(46,26,44,.16);opacity:0;transform-origin:10% 100%}}
#s01-bubble:after{{content:'';position:absolute;left:-18px;bottom:34px;border:18px solid transparent;border-right-color:#fff;border-left:0}}
#s01-bubble em{{font-style:normal;color:{MAG}}}
""")
    sc.add(f'    <div class="bg" id="s01-bg"></div>')
    sc.add('    <img id="s01-art" src="assets/img/so-no-handover.webp" />')
    sc.add('    <div id="s01-clock">7:00</div><div id="s01-shop">Tạp hóa Phú Lộc</div><div id="s01-sub">Buổi sáng · khách đông</div>')
    sc.add('    <div class="chip" id="s01-c1" style="left:420px;top:300px;opacity:0">2 gói mì</div>')
    sc.add('    <div class="chip" id="s01-c2" style="left:300px;top:390px;opacity:0">1 chai nước mắm</div>')
    sc.add('    <div id="s01-bubble">“Cô ghi sổ giùm,<br/>cuối tuần <em>con gửi</em>.”</div>')
    sc.fromto("#s01-art", {"scale": 1.0, "x": 0}, {"scale": 1.06, "x": -20, "duration": plan['s01']['dur'], "ease": "none"}, 0)
    sc.fromto("#s01-clock", {"scale": 1.08, "opacity": 1}, {"scale": 1, "duration": 0.8, "ease": "power3.out"}, 0)
    b = beat("s01", "Chị Hoa lấy")
    sc.pop("#s01-c1", b + 0.3)
    sc.pop("#s01-c2", b + 1.3)
    sc.pop("#s01-bubble", beat("s01", "Cô ghi sổ") - 0.1, 0.5, 0.8)
    sc.write()


def s02():
    sc = Scene("s02")
    sc.css.append(f"""#s02-bg{{background:#efe6dc}}
#s02-book{{position:absolute;left:560px;top:150px;width:800px;height:640px;background:#fffdf6;border-radius:12px;box-shadow:0 30px 60px rgba(46,26,44,.18);
 background-image:linear-gradient(90deg,transparent 88px,#e8a0a0 88px,#e8a0a0 91px,transparent 91px),repeating-linear-gradient(#fffdf6 0 54px,#c9d6ea 54px 56px)}}
.scr{{position:absolute;height:14px;border-radius:7px;background:#5b6b86;opacity:.55}}
.strike{{position:absolute;height:5px;background:#c0392b;border-radius:3px;transform-origin:0 50%}}
#s02-q{{position:absolute;left:0;right:0;top:812px;text-align:center;font-weight:800;font-size:76px;color:{PLUM};opacity:0}}
#s02-q span{{color:{MAG}}}
.tag{{font-size:28px}} .tag.red{{color:#b42318}} .tag.amb{{color:#9a5b00}}
""")
    sc.add('    <div class="bg" id="s02-bg"></div><div id="s02-book">')
    rows = [(110, 330), (110, 260), (110, 380), (110, 300), (110, 350), (110, 240), (110, 320), (110, 280), (110, 360), (110, 270)]
    for i, (x, w) in enumerate(rows):
        sc.add(f'      <div class="scr" style="left:{x}px;top:{38+i*56}px;width:{w}px"></div><div class="scr" style="left:{x+w+40}px;top:{38+i*56}px;width:{120+(i*37)%90}px"></div>')
    for i in (1, 3, 6, 8):
        sc.add(f'      <div class="strike" id="s02-st{i}" style="left:100px;top:{42+i*56}px;width:{rows[i][1]+200}px;transform:rotate(-1.5deg) scaleX(0)"></div>')
    sc.add('    </div>')
    tags = [("Đã trễ hẹn 2 lần", "red", 250, 210, -6), ("Nợ 45 ngày chưa trả", "red", 1290, 250, 5),
            ("Quá hạn 10 ngày", "red", 330, 520, 4), ("Chưa trả lần nào", "amb", 1340, 470, -5),
            ("Hạn 06/12 · 600.000đ", "amb", 470, 690, -3), ("Nợ 20 ngày chưa trả", "amb", 1180, 650, 6),
            ("Hẹn ngày trả?", "amb", 840, 95, -2)]
    b0 = beat("s02", "Nhưng tới")
    for i, (txt, c, x, y, r) in enumerate(tags):
        sc.add(f'    <div class="chip tag {c}" id="s02-t{i}" style="left:{x}px;top:{y}px;opacity:0;transform:rotate({r}deg)">{txt}</div>')
        sc.fromto(f"#s02-t{i}", {"scale": 1.6, "opacity": 0, "rotation": r * 2}, {"scale": 1, "opacity": 1, "rotation": r, "duration": 0.35, "ease": "power4.out"}, round(b0 + 0.15 + i * 0.62, 2))
    sc.fromto("#s02-book", {"rotation": -1}, {"rotation": -3, "duration": 1.2, "ease": "power2.out"}, 0)
    for n, i in enumerate((1, 3, 6, 8)):
        sc.fromto(f"#s02-st{i}", {"scaleX": 0}, {"scaleX": 1, "duration": 0.3, "ease": "power2.out"}, round(0.9 + n * 0.35, 2))
    sc.add('    <div id="s02-q">Ai <span>chưa</span> thanh toán?</div>')
    tq = beat("s02", "ai đã thanh")
    sc.wipe("#s02-q", tq + 0.2, 0.6)
    tend = beat("s02", "cô Ba không")
    for i in range(len(tags)):
        sc.fromto(f"#s02-t{i}", {"x": 0}, {"x": (-1) ** i * 10, "duration": 0.07, "yoyo": True, "repeat": 5, "ease": "sine.inOut"}, round(tend + 0.05 * i, 2))
    sc.write()


def s03():
    sc = Scene("s03")
    d = plan["s03"]["dur"]
    sc.css.append(f"""#s03-bg{{background:{PAPER}}}
#s03-lock{{position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:960px 430px}}
#s03-logo{{position:absolute;left:660px;top:350px;width:600px;transform-origin:50% 50%}}
#s03-tag{{position:absolute;left:0;right:0;top:560px;text-align:center;font-weight:600;font-size:48px;color:{PLUM};opacity:0}}
.pill{{position:absolute;top:150px;padding:12px 28px;border-radius:999px;background:{MAG};color:#fff;font-weight:800;font-size:30px;opacity:0}}
#s03-lab1,#s03-lab2{{position:absolute;font-weight:800;font-size:30px;color:{PLUM};opacity:0}}
""")
    sc.add(f'    <div class="bg" id="s03-bg"></div>')
    cam_p = phone(sc, "s03-ph", 330, 255, [("s03-p1", "ph-01-home.png", 844)], scale=0.78)
    cam_b = browser(sc, "s03-br", 760, 268, 900, [("s03-b1", "web-so-evening.png")])
    sc.add('    <div id="s03-lock"><img id="s03-logo" src="assets/img/modebt-logo.svg" /><div id="s03-tag">Sổ công nợ cho cửa hàng nhỏ</div></div>')
    sc.add('    <div id="s03-lab1" style="left:400px;top:895px">Ở quầy</div><div id="s03-lab2" style="left:1080px;top:895px">Ở nhà, trên máy tính</div>')
    sc.add('    <div class="pill" id="s03-p-a" style="left:1290px;top:60px">Không cần cài app</div><div class="pill" id="s03-p-b" style="left:1620px;top:60px">Miễn phí</div>')
    sc.fromto("#s03-logo", {"scale": 0.2, "opacity": 0, "clipPath": "inset(0% 73% 0% 0%)"},
              {"scale": 1, "opacity": 1, "duration": 0.55, "ease": "back.out(1.6)"}, 0.25)
    sc.fromto("#s03-logo", {"clipPath": "inset(0% 73% 0% 0%)"}, {"clipPath": "inset(0% 0% 0% 0%)", "duration": 0.7, "ease": "power3.inOut"}, 0.85)
    sc.wipe("#s03-tag", beat("s03", "sổ công nợ") - 0.1, 0.6)
    tsplit = beat("s03", "Trên điện thoại") - 0.2
    sc.fromto("#s03-lock", {"y": 0, "x": 0, "scale": 1}, {"y": -315, "x": 0, "scale": 0.45, "duration": 0.6, "ease": "power3.inOut"}, tsplit)
    sc.fromto("#s03-ph", {"x": -500, "opacity": 1, "rotation": -6}, {"x": 0, "rotation": 0, "opacity": 1, "duration": 0.6, "ease": "power3.out"}, tsplit + 0.2)
    sc.wipe("#s03-lab1", tsplit + 0.7)
    tw = beat("s03", "trên máy tính") - 0.2
    sc.fromto("#s03-br", {"x": 700, "opacity": 1}, {"x": 0, "opacity": 1, "duration": 0.6, "ease": "power3.out"}, tw)
    sc.wipe("#s03-lab2", tw + 0.5)
    tp = beat("s03", "Không cần")
    sc.pop("#s03-p-a", tp)
    sc.pop("#s03-p-b", beat("s03", "và miễn phí"))
    sc.write()


def s04():
    sc = Scene("s04")
    sc.css.append(f"""#s04-bg{{background:{PAPER}}}
#s04-art{{position:absolute;left:110px;top:300px;height:600px}}
#s04-sheet{{position:absolute;left:0;bottom:0;width:360px;height:209px;border-radius:26px 26px 0 0;overflow:hidden;opacity:0}}
#s04-sheet img{{position:absolute;left:0;top:-4px;width:360px}}
#s04-dim{{position:absolute;inset:0;background:rgba(20,10,20,.35);opacity:0}}
.wave{{position:absolute;width:12px;border-radius:6px;background:{MAG};opacity:0}}
""")
    sc.add('    <div class="bg" id="s04-bg"></div>')
    title(sc, "s04-t", "Đông khách vẫn ghi kịp", "ghi kịp", kicker="Modebt AI · trên iPhone")
    sc.add('    <img id="s04-art" src="assets/img/so-no-owner-voice.webp" />')
    for i in range(7):
        sc.add(f'    <div class="wave" id="s04-w{i}" style="left:{700+i*26}px;top:{470-(i%3)*20}px;height:{50+(i%3)*40}px"></div>')
    ring_html = []
    cam = phone(sc, "s04-ph", 1250, 70,
                [("s04-a", "ph-01-home.png", 844), ("s04-b", "ph-02-hoa.png", 844), ("s04-c", "ph-03-saved.png", 844)],
                extra='<div id="s04-dim"></div>' + "{RINGS}")
    sc.html[-1] = sc.html[-1].replace("</div></div>\n    </div>", '</div><div id="s04-sheet"><img src="assets/shots/rec-sheet.png"/></div></div>\n    </div>')
    PX, PY = 1250 + 12, 70 + 12  # screen origin
    k = 360 / 390
    tmic = beat("s04", "cô Ba chỉ")
    # mic button at bottom right of composer (approx 347, 802 in 390-space)
    cursor(sc, "s04-cur", [(tmic + 0.3, PX + 347 * k, PY + 802 * k, True)])
    sc.fromto("#s04-dim", {"opacity": 0}, {"opacity": 1, "duration": 0.3}, tmic + 0.45)
    sc.fromto("#s04-sheet", {"y": 220, "opacity": 1}, {"y": 0, "opacity": 1, "duration": 0.45, "ease": "power3.out"}, tmic + 0.45)
    tsay = beat("s04", "Chị Hoa mua")
    for i in range(7):
        sc.fromto(f"#s04-w{i}", {"opacity": 0, "scaleY": 0.3}, {"opacity": 0.85, "scaleY": 1, "duration": 0.18, "yoyo": True, "repeat": 7, "ease": "sine.inOut"}, round(tsay + i * 0.06, 2))
    tparse = beat("s04", "Modebt tự")
    sc.fromto("#s04-sheet", {"y": 0}, {"y": 220, "duration": 0.35, "ease": "power2.in"}, tparse - 0.4)
    sc.fromto("#s04-dim", {"opacity": 1}, {"opacity": 0, "duration": 0.3}, tparse - 0.3)
    swap(sc, "s04-a", "s04-b", tparse - 0.1)
    st = cam.state
    rings = []
    x, y, w, h = BOX["ph-02-hoa"]["Ghi Chị Hoa mua chịu 85.000đ"]
    for rid, (bx, by, bw, bh), t in [("s04-r1", (40, 245, 310, 44), tparse + 0.9), ("s04-r2", (40, 330, 310, 54), tparse + 1.7)]:
        rings.append(f'<div class="ring" id="{rid}" style="left:{bx*k}px;top:{by*k}px;width:{bw*k}px;height:{bh*k}px;border-width:3px"></div>')
        sc.fromto(f"#{rid}", {"opacity": 0}, {"opacity": 1, "duration": 0.3}, round(t, 2))
        sc.out(f"#{rid}", round(beat("s04", "Bấm Xác") - 0.4, 2))
    sc.add(f'    <div class="callout" id="s04-k1" style="left:830px;top:300px;opacity:0"><small>Đối tác</small><b>Chị Hoa</b></div>')
    sc.add(f'    <div class="callout" id="s04-k2" style="left:830px;top:470px;opacity:0"><small>Số tiền</small><b class="green">85.000đ</b></div>')
    sc.pop("#s04-k1", tparse + 0.9)
    sc.pop("#s04-k2", tparse + 1.7)
    tok = beat("s04", "Bấm Xác")
    sc.out("#s04-k1", tok - 0.5)
    sc.out("#s04-k2", tok - 0.5)
    bx, by = center("ph-02-hoa", "Xác nhận")
    cursor(sc, "s04-cur2", [(tok + 0.5, PX + (bx + 20) * k, PY + by * k, True)])
    swap(sc, "s04-b", "s04-c", tok + 0.6, 0.2)
    hx, hy, hw, hh = BOX["ph-03-saved"]["Hoàn tác"]
    rings.append(f'<div class="ring" id="s04-r3" style="left:{(hx-14)*k}px;top:{(hy-10)*k}px;width:{(hw+40)*k}px;height:{(hh+20)*k}px;border-width:3px"></div>')
    sc.fromto("#s04-r3", {"opacity": 0, "scale": 1.3}, {"opacity": 1, "scale": 1, "duration": 0.35, "ease": "back.out(2)"}, beat("s04", "lỡ sai") + 0.6)
    sc.add('    <div class="callout" id="s04-k3" style="left:830px;top:330px;opacity:0"><small>Lỡ sai?</small><b>Hoàn tác</b></div>')
    sc.pop("#s04-k3", beat("s04", "lỡ sai") + 0.6)
    i = [n for n, h in enumerate(sc.html) if "{RINGS}" in h][0]
    sc.html[i] = sc.html[i].replace("{RINGS}", "".join(rings))
    sc.write()


def s05():
    sc = Scene("s05")
    sc.css.append(f"""#s05-bg{{background:{PAPER}}}""")
    sc.add('    <div class="bg" id="s05-bg"></div>')
    title(sc, "s05-t", "Chụp hoá đơn, AI ghi giúp", "AI ghi giúp", kicker="Hàng nhập chịu")
    k = 360 / 390
    rings = []
    cam = phone(sc, "s05-ph", 1250, 70, [("s05-a", "03-plus-menu-390.png", 844), ("s05-b", "r15-ocr-draft-390.png", 844)], extra="{RINGS}")
    PX, PY = 1262, 82
    tsnap = beat("s05", "Chụp hoá")
    cursor(sc, "s05-cur", [(tsnap - 0.1, PX + 95 * k, PY + 665 * k, True)])
    swap(sc, "s05-a", "s05-b", tsnap + 0.2, 0.25)
    tai = beat("s05", "trợ lý AI")
    cards = [("s05-k1", "Hoá đơn GTGT", "Số 0000123 · 03/12/2026", "", tai + 0.3, 250),
             ("s05-k2", "Bên bán", "Đại lý nước giải khát Thành Công", "", tai + 1.1, 420),
             ("s05-k3", "Nước giải khát · 2 thùng", "555.556đ", "blue", tai + 1.9, 590)]
    for cid, small, big, cls, t, top in cards:
        sc.add(f'    <div class="callout" id="{cid}" style="left:140px;top:{top}px;opacity:0"><small>{small}</small><b class="{cls}">{big}</b></div>')
        sc.fromto(f"#{cid}", {"x": 700, "opacity": 0, "scale": 0.7}, {"x": 0, "opacity": 1, "scale": 1, "duration": 0.5, "ease": "power3.out"}, round(t, 2))
    tc = beat("s05", "cô Ba xác")
    rings.append(f'<div class="ring" id="s05-r1" style="left:{50*k}px;top:{298*k}px;width:{300*k}px;height:{58*k}px;border-width:3px"></div>')
    sc.fromto("#s05-r1", {"opacity": 0}, {"opacity": 1, "duration": 0.3}, tc + 0.3)
    sc.add('    <div class="chip" id="s05-k4" style="left:140px;top:790px;opacity:0;color:#a50064">Chưa ghi gì cho tới khi bạn xác nhận</div>')
    sc.pop("#s05-k4", tc - 0.5)
    i = [n for n, h in enumerate(sc.html) if "{RINGS}" in h][0]
    sc.html[i] = sc.html[i].replace("{RINGS}", "".join(rings))
    sc.write()


def web_scene(sid, bg_css, cls, ttl, acc, kicker, shots, url):
    sc = Scene(sid, cls)
    sc.css.append(f"#{sid}-bg{{{bg_css}}}")
    sc.add(f'    <div class="bg" id="{sid}-bg"></div>')
    title(sc, f"{sid}-t", ttl, acc, kicker=kicker)
    W = 1180
    cam = browser(sc, f"{sid}-br", (1920 - W) // 2 + 90, 190, W, shots, url=url, extra="{RINGS}")
    return sc, cam, W


def fill_rings(sc, rings):
    i = [n for n, h in enumerate(sc.html) if "{RINGS}" in h][0]
    sc.html[i] = sc.html[i].replace("{RINGS}", "".join(rings))


def wring(rings, sc, rid, k, box, t, until=None):
    x, y, w, h = box
    rings.append(f'<div class="ring" id="{rid}" style="left:{(x-8)*k}px;top:{(y-8)*k}px;width:{(w+16)*k}px;height:{(h+16)*k}px;border-width:3px"></div>')
    sc.fromto(f"#{rid}", {"opacity": 0, "scale": 1.15}, {"opacity": 1, "scale": 1, "duration": 0.35, "ease": "back.out(2)"}, round(t, 2))
    if until:
        sc.out(f"#{rid}", round(until, 2))


DARK = f"background:{PLUM}"


def s06():
    sc, cam, W = web_scene("s06", DARK, "dark", "Ghi ở quầy, xem ở nhà", "xem ở nhà", "19:30 · Web trên máy tính",
                           [("s06-a", "web-so-evening.png"), ("s06-b", "web-so-day.png")], "tomorrow.io.vn/so")
    k = W / 1440
    rings = []
    sc.fromto("#s06-br", {"y": 80, "scale": 0.94, "opacity": 0}, {"y": 0, "scale": 1, "opacity": 1, "duration": 0.7, "ease": "power3.out"}, 0.2)
    t1 = beat("s06", "Những gì")
    cam.move(t1, 845, 250, 1.5)
    wring(rings, sc, "s06-r1", k, (660, 135, 380, 210), t1 + 0.5, beat("s06", "Lịch thu") - 0.2)
    t2 = beat("s06", "Lịch thu")
    swap(sc, "s06-a", "s06-b", t2 - 0.1, 0.3)
    cam.move(t2, 780, 650, 1.4)
    t3 = beat("s06", "và việc")
    cam.move(t3 - 0.2, 1265, 560, 1.55)
    x, y, w, h = BOX["web-so-day"]["Việc nên làm hôm"]
    wring(rings, sc, "s06-r2", k, (1118, 352, 300, 260), t3 + 0.4)
    fill_rings(sc, rings)
    sc.write()


def s07():
    sc, cam, W = web_scene("s07", DARK, "dark", "Hôm nay nên nhắc ai?", "nhắc ai?", "Khách hàng",
                           [("s07-a", "web-customers-after.png")], "tomorrow.io.vn/customers")
    k = W / 1440
    rings = []
    cam.move(0.3, 1150, 330, 1.55)
    t2 = beat("s07", "tiền đang")
    cam.move(t2 - 0.2, 640, 640, 1.55)
    wring(rings, sc, "s07-r1", k, (600, 500, 120, 400), t2 + 0.3, beat("s07", "và khách") - 0.1)
    t3 = beat("s07", "và khách")
    cam.move(t3, 560, 260, 1.55)
    x, y, w, h = BOX["web-customers-after"]["Khách đang nợ tiệm"]
    fill_rings(sc, rings)
    sc.write()


def s08():
    sc, cam, W = web_scene("s08", DARK, "dark", "Đến hạn không bị bất ngờ", "không bị bất ngờ", "Nhà cung cấp",
                           [("s08-a", "web-suppliers.png")], "tomorrow.io.vn/suppliers")
    k = W / 1440
    rings = []
    cam.move(0.3, 845, 260, 1.3)
    t2 = beat("s08", "khoản nào trong")
    cam.move(t2 - 0.2, 620, 800, 1.6)
    wring(rings, sc, "s08-r1", k, (282, 760, 830, 130), t2 + 0.3, beat("s08", "và tiền") - 0.1)
    t3 = beat("s08", "và tiền")
    cam.move(t3 - 0.1, 845, 330, 1.45)
    wring(rings, sc, "s08-r2", k, tuple(BOX["web-suppliers"]["Tiền tiệm có đủ trả hết"]), t3 + 0.4)
    fill_rings(sc, rings)
    sc.write()


def s09():
    sc, cam, W = web_scene("s09", DARK, "dark", "Hỏi sổ như nhắn tin", "như nhắn tin", "Trợ lý AI",
                           [("s09-a", "web-ai-typed.png"), ("s09-b", "web-ai.png")], "tomorrow.io.vn/ai")
    k = W / 1440
    rings = []
    cam.move(0.3, 840, 760, 1.5)
    wring(rings, sc, "s09-r0", k, tuple(BOX["web-ai-typed"]["q"]), 0.9, beat("s09", "Bảy ngày") - 0.3)
    t2 = beat("s09", "Bảy ngày")
    swap(sc, "s09-a", "s09-b", t2 - 0.2, 0.3)
    cam.move(t2, 900, 280, 1.5)
    wring(rings, sc, "s09-r1", k, tuple(BOX["web-ai"]["Cần trả trong 7 ngày"]), t2 + 0.4, beat("s09", "để trả") - 0.05)
    t25 = beat("s09", "để trả")
    cam.move(t25, 1150, 320, 1.9)
    wring(rings, sc, "s09-r2", k, (1140, 296, 124, 40), t25 + 0.35)
    fill_rings(sc, rings)
    sc.write()


def s10():
    sc = Scene("s10")
    sc.css.append(f"""#s10-bg{{background:{PINK}}}
#s10-art{{position:absolute;left:200px;top:190px;height:720px;opacity:0}}
#s10-scan{{position:absolute;left:92px;width:206px;height:6px;background:{MAG};box-shadow:0 0 22px 6px rgba(165,0,100,.45);opacity:0}}
""")
    sc.add('    <div class="bg" id="s10-bg"></div>')
    title(sc, "s10-t", "Một cuốn sổ, hai bên cùng xem", "hai bên cùng xem", kicker="Gửi sổ cho khách")
    W = 1180
    k = W / 1440
    bl = (1920 - W) // 2 + 90
    rings = []
    cam = browser(sc, "s10-br", bl, 190, W, [("s10-a", "web-hoa-share.png"), ("s10-b", "web-hoa-receive.png"), ("s10-c", "web-hoa-paid.png")],
                  url="tomorrow.io.vn/customers", extra="{RINGS}")
    # phone with customer statement (390 x 1457 css)
    sc.add('    <img id="s10-art" src="assets/img/so-no-customer-qr.webp" />')
    pcam = phone(sc, "s10-ph", 1330, 150, [("s10-st", "statement.png", 1457)], extra='<div id="s10-scan" style="top:300px"></div>{PRINGS}')
    pk = 360 / 390
    # part A: share link from the web
    sc.fromto("#s10-br", {"y": 60, "opacity": 0}, {"y": 0, "opacity": 1, "duration": 0.5, "ease": "power3.out"}, 0.1)
    cam.move(0.4, 1150, 520, 1.35)
    bx, by = center("web-hoa-share", "Gửi sổ cho khách xem")
    gx, gy = cam.pt(bx, by)
    cursor(sc, "s10-cur", [(2.2, bl + gx, 230 + gy, True)])
    tlink = beat("s10", "xem bằng")
    cam.move(2.6, 1150, 700, 1.75)
    wring(rings, sc, "s10-r1", k, (930, 655, 440, 70), tlink + 0.2, 6.0)
    # part B: the customer's phone
    tB = beat("s10", "Chị Hoa mở") - 0.5
    sc.fromto("#s10-br", {"opacity": 1, "scale": 1}, {"opacity": 0, "scale": 0.9, "duration": 0.4, "ease": "power2.in"}, tB)
    sc.fromto("#s10-art", {"x": -300, "opacity": 0}, {"x": 0, "opacity": 1, "duration": 0.6, "ease": "power3.out"}, tB + 0.2)
    sc.fromto("#s10-ph", {"y": 900, "opacity": 1, "rotation": 8}, {"y": 0, "rotation": 0, "opacity": 1, "duration": 0.7, "ease": "power3.out"}, tB + 0.3)
    pcam.jump(0)
    t_hist = beat("s10", "từng lần")
    pcam.move(t_hist, 195, 1290, 1.0, 0.8)
    t_own = beat("s10", "và chỉ thấy")
    pcam.move(t_own - 0.2, 195, 80, 1.0, 0.8)
    prings = [f'<div class="ring" id="s10-pr1" style="left:{6*pk}px;top:{8*pk}px;width:{372*pk}px;height:{72*pk}px;border-color:#fff;border-width:3px"></div>']
    sc.fromto("#s10-pr1", {"opacity": 0}, {"opacity": 1, "duration": 0.3}, t_own + 0.5)
    sc.out("#s10-pr1", beat("s10", "Mã thanh") - 0.1)
    sc.add('    <div class="callout" id="s10-k1" style="left:840px;top:330px;opacity:0"><small>Khách chỉ xem</small><b>Sổ của riêng mình</b></div>')
    sc.pop("#s10-k1", t_own + 0.5)
    sc.out("#s10-k1", beat("s10", "Mã thanh") - 0.1)
    t_qr = beat("s10", "Mã thanh")
    pcam.move(t_qr, 195, 330, 1.15)
    sc.add('    <div class="callout" id="s10-k2" style="left:840px;top:330px;opacity:0"><small>Điền sẵn số tiền</small><b class="green">85.000đ</b></div>')
    sc.pop("#s10-k2", t_qr + 0.4)
    t_scan = beat("s10", "chị mở MoMo")
    sc.fromto("#s10-scan", {"y": 0, "opacity": 0.95}, {"y": 200, "opacity": 0.95, "duration": 0.9, "ease": "sine.inOut", "yoyo": True, "repeat": 1}, t_scan + 0.3)
    sc.set("#s10-scan", {"opacity": 0}, round(t_scan + 2.2, 2))
    # part C: money comes in, the shop records it
    tC = beat("s10", "Tiền về") - 0.3
    sc.out("#s10-k2", tC - 0.2)
    sc.fromto("#s10-ph", {"opacity": 1}, {"opacity": 0, "y": 80, "duration": 0.35, "ease": "power2.in"}, tC)
    sc.fromto("#s10-art", {"opacity": 1}, {"opacity": 0, "duration": 0.3}, tC)
    sc.set("#s10-a", {"opacity": 0}, tC)
    sc.set("#s10-b", {"opacity": 1}, tC)
    cam.jump(tC, 720, 680, 1.35)
    sc.fromto("#s10-br", {"opacity": 0, "scale": 0.92}, {"opacity": 1, "scale": 1, "duration": 0.45, "ease": "power3.out"}, tC + 0.1)
    bx, by = center("web-hoa-receive", "Xác nhận nhận tiền")
    gx, gy = cam.pt(bx, by)
    tpay = beat("s10", "cô Ba bấm")
    cursor(sc, "s10-cur2", [(tpay + 0.6, bl + gx, 230 + gy, True)])
    swap(sc, "s10-b", "s10-c", tpay + 0.75, 0.25)
    cam.move(tpay + 1.0, 1150, 260, 1.6)
    x, y, w, h = BOX["web-hoa-paid"]["Còn nợ tiệm"]
    wring(rings, sc, "s10-r2", k, (x, y, 260, 90), beat("s10", "sổ hai bên") + 0.2)
    fill_rings(sc, rings)
    i = [n for n, h in enumerate(sc.html) if "{PRINGS}" in h][0]
    sc.html[i] = sc.html[i].replace("{PRINGS}", "".join(prings))
    sc.write()


def s11():
    sc = Scene("s11")
    sc.css.append(f"""#s11-bg{{background:{MAG}}}
.big{{position:absolute;left:0;right:0;text-align:center;font-weight:800;font-size:150px;letter-spacing:-0.03em;color:#fff;opacity:0}}
.big span{{color:#ffd3ea}}
""")
    sc.add('    <div class="bg" id="s11-bg"></div>')
    sc.add('    <div class="big" id="s11-l1" style="top:250px">Bán chịu dễ ghi.</div>')
    sc.add('    <div class="big" id="s11-l2" style="top:470px">Đến hẹn <span>dễ nhớ.</span></div>')
    sc.wipe("#s11-l1", 0.3, 0.7)
    sc.wipe("#s11-l2", beat("s11", "tất cả") - 0.6, 0.7)
    sc.write()


def s12():
    sc = Scene("s12")
    sc.css.append(f"""#s12-bg{{background:#fff}}
#s12-logo{{position:absolute;left:640px;top:200px;width:620px}}
#s12-tag{{position:absolute;left:646px;top:395px;font-weight:600;font-size:46px;color:{PLUM};opacity:0}}
.entry{{position:absolute;left:646px;display:flex;align-items:center;gap:18px;font-size:40px;font-weight:800;color:{PLUM};opacity:0}}
.entry small{{font-size:28px;font-weight:600;color:#7a6470}}
.entry i{{display:block;width:16px;height:16px;border-radius:50%;background:{MAG}}}
#s12-qr{{position:absolute;left:1420px;top:220px;width:300px;border-radius:24px;padding:18px;background:#fff;box-shadow:0 24px 60px rgba(46,26,44,.18);opacity:0}}
#s12-qrl{{position:absolute;left:1420px;top:560px;width:336px;text-align:center;font-size:28px;font-weight:600;color:#7a6470;opacity:0}}
#s12-btn{{position:absolute;left:646px;top:760px;padding:22px 44px;border-radius:999px;background:{MAG};color:#fff;font-weight:800;font-size:40px;opacity:0}}
""")
    sc.add('    <div class="bg" id="s12-bg"></div>')
    sc.add('    <img id="s12-logo" src="assets/img/modebt-logo.svg" />')
    sc.add('    <div id="s12-tag">Sổ công nợ cho cửa hàng nhỏ</div>')
    sc.add('    <div class="entry" id="s12-e1" style="top:520px"><i></i>tomorrow.io.vn <small>· web trên máy tính</small></div>')
    sc.add('    <div class="entry" id="s12-e2" style="top:600px"><i></i>tomorrow.io.vn/ai <small>· Modebt AI cho iPhone</small></div>')
    sc.add('    <img id="s12-qr" src="assets/img/qr-tomorrow.png" /><div id="s12-qrl">Quét để mở tomorrow.io.vn</div>')
    sc.add('    <div id="s12-btn">Bắt đầu miễn phí</div>')
    sc.add('    <div id="s12-cr" style="position:absolute;left:646px;top:915px;font-size:28px;color:#6e5f6a">Nhạc: “Carefree” – Kevin MacLeod (incompetech.com) · CC BY 4.0</div>')
    sc.fromto("#s12-logo", {"clipPath": "inset(0% 73.5% 0% 0%)", "scale": 0.3, "rotation": -20, "opacity": 0},
              {"scale": 1, "rotation": 0, "opacity": 1, "duration": 0.6, "ease": "back.out(1.7)"}, 0.1)
    sc.fromto("#s12-logo", {"clipPath": "inset(0% 73.5% 0% 0%)"}, {"clipPath": "inset(0% 0% 0% 0%)", "duration": 0.7, "ease": "power3.inOut"}, 0.75)
    sc.wipe("#s12-tag", 1.3)
    sc.wipe("#s12-e1", beat("s12", "Dùng trên") + 1.6)
    sc.wipe("#s12-e2", beat("s12", "hoặc thêm") + 0.3)
    sc.pop("#s12-qr", beat("s12", "Dùng trên") + 2.2, 0.5, 0.7)
    sc.wipe("#s12-qrl", beat("s12", "Dùng trên") + 2.6)
    sc.pop("#s12-btn", beat("s12", "hoặc thêm") + 2.2, 0.5, 0.7)
    sc.write()


def captions():
    css = FONTS + """
#root{position:absolute;inset:0;font-family:'Momo Trust Sans',sans-serif}
.cap{position:absolute;left:0;right:0;bottom:46px;text-align:center;opacity:0;visibility:hidden}
.cap span{display:inline-block;max-width:1500px;background:rgba(28,14,26,.86);color:#fff;font-weight:600;font-size:46px;line-height:1.25;padding:10px 30px 12px;border-radius:16px}
"""
    groups, js = [], []
    for i, g in enumerate(caps):
        groups.append(f'    <div class="cap" id="cap{i}"><span>{html.escape(g["text"])}</span></div>')
        s, e = g["start"], g["end"]
        js.append(f'tl.set("#cap{i}",{{visibility:"visible"}},{s});')
        js.append(f'tl.fromTo("#cap{i}",{{opacity:0}},{{opacity:1,duration:0.12,ease:"power2.out"}},{s});')
        js.append(f'tl.to("#cap{i}",{{opacity:0,duration:0.1,ease:"power2.in"}},{round(e-0.1,2)});')
        js.append(f'tl.set("#cap{i}",{{opacity:0,visibility:"hidden"}},{e});')
    doc = f"""<template>
  <style>{css}</style>
  <div id="root" data-composition-id="captions" data-width="1920" data-height="1080">
{chr(10).join(groups)}
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
    {chr(10).join('    ' + j for j in js)}
    tl.set({{}}, {{}}, {TOTAL});
    window.__timelines["captions"] = tl;
  </script>
</template>
"""
    open(f"{ROOT}/compositions/captions.html", "w").write(doc)


def index():
    hosts, audio = [], []
    for sid, p in plan.items():
        hosts.append(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{p["start"]}" '
                     f'data-duration="{p["dur"]}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
        audio.append(f'      <audio id="vo-{sid}" class="clip" src="assets/voice/{sid}.wav" data-start="{p["vstart"]}" data-duration="{p["vdur"]}" data-track-index="3" data-volume="1"></audio>')
    doc = f"""<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: {PAPER}; }}
      #root {{ position: relative; width: 1920px; height: 1080px; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="1920" data-height="1080">
{chr(10).join(hosts)}
      <div id="captions" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="{TOTAL}" data-track-index="2" data-track-kind="captions" data-width="1920" data-height="1080"></div>
{chr(10).join(audio)}
      <audio id="bgm" class="clip" src="assets/music/bgm.m4a" data-start="0" data-duration="{TOTAL}" data-track-index="4" data-volume="0.22"></audio>
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      const tl = gsap.timeline({{ paused: true }});
      tl.set({{}}, {{}}, {TOTAL});
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
"""
    open(f"{ROOT}/index.html", "w").write(doc)


if __name__ == "__main__":
    os.makedirs(f"{ROOT}/compositions", exist_ok=True)
    for f in (s01, s02, s03, s04, s05, s06, s07, s08, s09, s10, s11, s12, captions, index):
        f()
    print("built", TOTAL, "s")
