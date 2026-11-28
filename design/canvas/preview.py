"""Tạo bản xem trước cục bộ: thay /_blob/<id> bằng ảnh trong assets/. File gốc trong project/ giữ nguyên cho canvas."""
import pathlib, re
root = pathlib.Path(__file__).parent
BLOBS = {
    "6953f8df7374ac111b4f3e7d2901c603": "so-no-shopkeeper-v1.webp",
    "6dfbb07880a4f0fd4e0b47e389c6484c": "so-no-customer-qr.webp",
    "ee0a4044be40bd4a65e342dd8f61b92a": "so-no-uncle-reminder.webp",
    "e60686e0451ab3005cc5a0ecdc451ce4": "so-no-owner-voice.webp",
    "e50558abb5175bdf638e606b2afef62a": "so-no-handover.webp",
}
out = root / "preview"; out.mkdir(exist_ok=True)
for f in (root / "project").glob("*.dc.html"):
    s = f.read_text()
    s = re.sub(r"/_blob/([0-9a-f]{32})", lambda m: "../assets/" + BLOBS.get(m.group(1), m.group(0)), s)
    s = s.replace('<script src="./support.js"></script>', "")
    s = re.sub(r'href="([A-Za-z-]+)\.dc\.html"', r'href="\1.html"', s)
    s = re.sub(r'href="(SME-[A-Za-z-]+)\.dc\.html(#[^"]+)"', r'href="\1.html\2"', s)
    (out / (f.name.replace(".dc.html", ".html"))).write_text(s)
print("preview/: " + ", ".join(sorted(p.name for p in out.glob("*.html"))))
