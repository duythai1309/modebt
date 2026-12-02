# Modebt AI PWA — Track B, vòng 9

- Commit sớm bước 1–2: `f027e86`. Merge shell lead từ `ba9a645` (merge `2d7534d`). Giọng nói/chia sẻ web: `bc36507`.
- Trong `mobile/`, chạy `npm run export:pwa`: AI variant, real mode, base `/ai`, API URL rỗng được ép để web dùng cùng origin. Output `public/ai/**` đã commit để Track A phục vụ; không deploy.
- Postprocess chép shell từ `mobile/web/pwa/`, bỏ viewport mặc định trước khi chèn head, title Modebt AI, chạy lại không chèn trùng. Không chép `head.html` như tài nguyên công khai.
- Build cần `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` công khai đúng môi trường. Không nhúng admin secret. Native giữ API URL hiện có; web dùng origin khi URL rỗng. Auth vẫn phiên Supabase ẩn danh, AsyncStorage web/localStorage giữ session; không migration/contract mới.
- Web audio đọc blob URL bằng fetch, giữ MIME thật (kể cả codecs), tên `voice.mp4` hoặc `voice.webm`; không đọc FileSystem. Giới hạn 4 MB. Có sóng âm dự phòng khi thiếu metering, lỗi quyền mic tiếng Việt và dọn blob/recorder theo lifecycle hiện có.
- Lời nhắc AI dùng navigator.share; hủy share không chuyển sang phương án khác. Nếu không hỗ trợ/lỗi, sao chép + thông báo; clipboard không dùng được thì mở SMS có nội dung được encode. Native giữ Share.share.
- QA: 131 unit tests qua; typecheck/lint/check:shared sạch; export:pwa thành công. AI e2e 2/2 qua. PWA e2e 3/3 qua, gồm từ chối quyền mic có lời hướng dẫn tiếng Việt. Suite chạy cổng 8087 ở 390×844, dùng bản real-mode export và chặn Supabase/API bằng fixtures: asset/font dưới /ai, metadata và một viewport, bearer cùng origin, reload giữ UUID/sổ/hội thoại, MediaRecorder WebM → multipart transcribe. MP4 Safari được kiểm tra ở unit; chưa kiểm tra phần cứng Safari iPhone trong vòng này.

```sh
cd mobile
npm test
npm run typecheck
npm run lint
npx playwright test --config playwright.pwa.config.ts
npx playwright test --config playwright.ai.config.ts
npm run export:pwa
```

Track A cần rewrite `/ai` và các route không phải tài nguyên về `/ai/index.html`, giữ nguyên tài nguyên `/ai/_expo` và `/ai/assets`; cache theo brief. Không gọi Supabase/backend thật trong e2e, không dùng cổng 3100/3102. Không có service worker/offline cache trong bản này.
