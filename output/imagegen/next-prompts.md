# Ảnh minh họa tiếp theo cho landing page Sổ Nợ

Giữ đúng phong cách và chất lượng của `so-no-shopkeeper-v1.png`: flat editorial vector, giải phẫu góc cạnh, da ấm, viền mảnh tối, cel shading tiết chế. Dùng chính ảnh đó (và ảnh tham chiếu phong cách người dùng đã đưa) làm style reference để bốn nhân vật trông như cùng một bộ.

Quy tắc chung cho MỌI ảnh (nối vào cuối mỗi prompt):
"Fully transparent alpha background, isolated character(s) only, clean edges with NO glow, halo or colored fringe around the silhouette. Entire head and all hands fully inside frame with comfortable transparent margins. No buildings, no scenery, no floor, no background shape, no typography, no letters, no numbers, no logos, no MoMo branding, no watermarks, no floating icons, no sparkles, no gradients, no photorealism, no 3D, no extra limbs, anatomically correct hands. Original characters, consistent style with the provided shopkeeper illustration."

Kích thước 1536×1024 (ngang) trừ khi ghi khác. Lưu PNG RGBA vào `output/imagegen/` theo tên dưới đây, kèm file `<tên>-prompt.txt`. Sau khi gen: kiểm tra ảnh có kênh alpha thật (góc ảnh trong suốt) và không có viền sáng; nếu có, chạy cleanup pass như ảnh v1.

1. `so-no-customer-qr.png` — Khách cùng xem sổ
   "Use case: illustration-story. ORIGINAL friendly young Vietnamese woman about 27, long straight black hair with a small pink hair clip, white collared shirt under an open soft pink cardigan (#FF9EC8), small magenta crossbody bag (#A50064). Waist-up three-quarter view. She holds a smartphone up with both hands, scanning a payment QR code; the phone screen shows an abstract cream ledger card with one magenta rounded block and a simple square QR-like pattern, no readable text. Relaxed happy expression, slight smile."

2. `so-no-uncle-reminder.png` — Nhắc nợ khéo
   "Use case: illustration-story. ORIGINAL Vietnamese man about 58, short salt-and-pepper hair, small moustache, warm laughing eyes with smile lines, tan skin, blue plaid short-sleeve shirt. Full body, sitting on a low red plastic stool (typical Vietnamese street stool), relaxed posture, reading a chat message on a smartphone held in one hand, other hand resting on his knee. Beside him on the ground only a small glass of iced tea. Phone screen shows abstract blue chat bubbles, no readable text."

3. `so-no-owner-voice.png` — Ghi bằng giọng nói
   "Use case: illustration-story. ORIGINAL Vietnamese female grocery shop owner about 48, dark hair in a low bun with a few grey strands, small gold earrings, wearing a teal áo bà ba (traditional southern Vietnamese blouse, #1F9E89) with small cream buttons. Waist-up three-quarter view. She speaks cheerfully into a smartphone held near her mouth, other hand gesturing open-palm toward the viewer as if explaining. Phone screen shows an abstract magenta waveform bar and cream rows, no readable text."

4. `so-no-handover.png` — Cách dùng / kêu gọi cuối trang (ảnh ngang 1536×1024)
   "Use case: illustration-story. Two ORIGINAL characters: the male shopkeeper from the reference illustration (same face, magenta short-sleeve shirt) on the left handing a small bag of groceries (rice bag, instant noodle packs with abstract colors, no text) across a simple waist-high counter edge to a smiling Vietnamese woman customer about 35 in a mustard yellow blouse on the right, who is showing him her phone with an abstract green 'paid' checkmark card. Both waist-up, friendly neighbourly moment. The counter is only a simple flat magenta strip at the bottom, no shop background."

Xong thì báo: tên file, kích thước, đã kiểm tra alpha chưa, ảnh nào cần gen lại.
