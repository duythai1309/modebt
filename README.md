# Modebt – Sổ công nợ cho cửa hàng nhỏ

Modebt thay cuốn sổ ghi nợ giấy của tiệm tạp hóa và cửa hàng nhỏ.

- Chủ tiệm ghi bán chịu và nhập hàng chịu bằng lời nói hoặc ảnh hoá đơn. Trợ lý AI tự tách tên khách và số tiền, nhưng chỉ ghi vào sổ khi chủ tiệm bấm **Xác nhận**.
- Trên máy tính, chủ tiệm xem lịch thu – trả, biết hôm nay nên nhắc ai và tuần này cần trả nhà cung cấp bao nhiêu.
- Khách nhận một đường link để xem sổ của riêng mình và quét mã MoMo đã điền sẵn số tiền để trả.

| | Địa chỉ |
|---|---|
| Web (máy tính) | https://tomorrow.io.vn |
| Modebt AI (iPhone, thêm vào màn hình chính) | https://tomorrow.io.vn/ai |

Cách dùng thử và tài khoản cho Ban giám khảo nằm trong tài liệu hướng dẫn PDF nộp kèm.

---

## 1. Cấu trúc mã nguồn

| Thư mục | Nội dung |
|---|---|
| `app/`, `components/` | Web app Next.js (App Router): Tổng quan, Khách hàng, Nhà cung cấp, Cài đặt, trang khách xem sổ `/s/[token]`, đăng nhập |
| `app/api/` | API: sổ, khách và nhà cung cấp, lời nhắc, trợ lý AI (`/api/ai/*`), lịch sử hội thoại |
| `lib/` | Logic dùng chung: `contracts.ts` (schema zod dùng chung web và app), `core/` (tính số dư và lịch thu – trả bằng code), `server/ai/` (agent, công cụ đọc sổ, nhận giọng nói, đọc hoá đơn) |
| `mobile/` | Modebt AI: app Expo / React Native, xuất ra web dạng PWA tại `/ai` |
| `public/ai/` | Bản build tĩnh của Modebt AI (sinh ra từ `mobile/` bằng `npm run export:pwa`) |
| `public/landing/` | Trang giới thiệu tại `/` |
| `supabase/migrations/` | Lược đồ CSDL Postgres, RLS, hàm và trigger bảo vệ dữ liệu |
| `e2e/`, `mobile/e2e*/` | Test end-to-end Playwright (chạy với dữ liệu giả lập) |
| `eval/` | Bộ đánh giá chất lượng AI (giọng nói, đọc hoá đơn, agent) |
| `design/`, `docs/` | Thiết kế, đặc tả, kế hoạch và ảnh chụp màn hình trong quá trình làm |
| `video/` | Video giới thiệu Modebt dựng bằng HyperFrames (HTML → video); bản dựng cuối ở `video/renders/` |

## 2. Cách chạy

Yêu cầu: Node.js 22 trở lên và npm.

### 2.1. Chạy thử nhanh với dữ liệu giả lập (không cần khoá API hay CSDL)

```bash
# Web app
npm ci
NEXT_PUBLIC_MOCK=1 npm run dev            # mở http://localhost:3000/so

# Modebt AI (bản iPhone, chạy trên trình duyệt)
cd mobile
npm ci
EXPO_PUBLIC_MOCK=1 npm run web:ai         # mở http://localhost:8085
```

Ở chế độ giả lập, dữ liệu là sổ mẫu nằm trong bộ nhớ và mất khi tải lại trang. Trợ lý AI dùng câu trả lời soạn sẵn, không gọi OpenAI.

### 2.2. Chạy với backend thật

1. Tạo một dự án Supabase và bật đăng nhập ẩn danh (Anonymous sign-ins). Người dùng đăng nhập bằng số điện thoại; bản demo không gửi mã OTP, server tạo phiên qua Supabase Auth bằng khoá service role.
2. Áp dụng lần lượt các file trong `supabase/migrations/`, ví dụ bằng `supabase db push` hoặc SQL Editor.
3. Sao chép `.env.example` thành `.env.local` rồi điền:

   | Biến | Ý nghĩa |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Địa chỉ và khoá công khai của Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | Khoá service role (chỉ dùng ở server) |
   | `OPENAI_API_KEY` | Khoá OpenAI |
   | `OPENAI_MODEL` | Model cho trợ lý AI |
   | `OPENAI_VISION_MODEL`, `OPENAI_TRANSCRIBE_MODEL` | Model đọc hoá đơn và nhận giọng nói (không bắt buộc) |
   | `NEXT_PUBLIC_APP_URL` | Địa chỉ web, dùng để tạo link gửi khách |

4. Chạy:

   ```bash
   npm ci
   npm run dev
   ```

5. Build lại Modebt AI để phục vụ tại `/ai`:

   ```bash
   cd mobile && npm ci && npm run export:pwa   # ghi vào ../public/ai
   ```

Bản chính thức chạy trên Vercel (`vercel.json`, vùng `sin1`), CSDL là Supabase vùng Singapore.

### 2.3. Kiểm thử

```bash
npm test                 # unit test web (Vitest)
npm run typecheck
npm run e2e              # Playwright, tự chạy server ở chế độ giả lập
cd mobile
npm test                 # unit test Modebt AI
npx playwright test -c playwright.ai.config.ts   # e2e Modebt AI (giả lập)
npx playwright test -c playwright.pwa.config.ts  # e2e PWA (API giả lập)
```

## 3. Công nghệ sử dụng

- **Web:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- **Modebt AI:** Expo SDK 58, React Native 0.88, Expo Router, React Native Web; xuất ra PWA (manifest và service worker riêng)
- **Backend và dữ liệu:** Next.js Route Handlers trên Vercel; Supabase (Postgres, Auth, Row Level Security)
- **AI:** OpenAI API
  - Agent có công cụ (function calling) đọc sổ và đề xuất thao tác. Mọi con số do code tính từ sổ; AI chỉ đề xuất, người dùng xác nhận mới ghi.
  - Nhận giọng nói tiếng Việt.
  - Đọc ảnh hoá đơn.
- **Thanh toán:** mã VietQR / MoMo sinh bằng thư viện `qrcode`; ứng dụng không xử lý tiền
- **Kiểm thử:** Vitest, Playwright

## 4. Tài sản có sẵn

| Tài sản | Nguồn và giấy phép |
|---|---|
| Phông chữ Momo Trust Sans (`public/fonts`, `mobile/assets/fonts`) | Phông chữ của MoMo, giấy phép SIL Open Font License 1.1 (kèm `OFL.txt`) |
| Hình linh vật MoMo và ảnh Moni (`mobile/assets/ai/`, biểu tượng PWA `mobile/assets/pwa/`) | Ảnh tham chiếu linh vật MoMo do nhóm cung cấp; biểu tượng PWA và các biến thể linh vật được tạo bằng công cụ tạo ảnh AI dựa trên ảnh tham chiếu đó (prompt kèm theo trong `mobile/assets/pwa/*.prompt.txt`) |
| Ảnh minh hoạ trang giới thiệu (`public/landing/*.webp`), `mobile/assets/voice-owner.webp` | Tạo bằng công cụ tạo ảnh AI |
| Bộ biểu tượng Lucide (`lucide-react`, `lucide-react-native`) | ISC |
| Logo Modebt (`public/modebt-logo.svg`, `public/modebt-icon.svg`) | Nhóm tự thiết kế |

Dữ liệu mẫu (tên tiệm, khách, nhà cung cấp, số tiền) là dữ liệu giả lập.

## 5. Thư viện mã nguồn mở

| Thư viện | Giấy phép | Dùng cho |
|---|---|---|
| next, react, react-dom | MIT | Web app |
| tailwindcss, @tailwindcss/turbopack | MIT | Giao diện web |
| @supabase/supabase-js, @supabase/ssr | MIT | CSDL, xác thực |
| openai | Apache-2.0 | Gọi OpenAI API |
| zod | MIT | Kiểm tra dữ liệu, hợp đồng API |
| qrcode | MIT | Mã thanh toán VietQR / MoMo |
| sharp | Apache-2.0 | Xử lý ảnh hoá đơn |
| lucide-react, lucide-react-native | ISC | Biểu tượng |
| expo và các module expo-* (router, audio, image-picker, image-manipulator, notifications, crypto, file-system, font, asset, clipboard, linking, linear-gradient, constants, status-bar) | MIT | Modebt AI |
| react-native, react-native-web, react-native-svg, react-native-screens, react-native-safe-area-context, react-native-url-polyfill | MIT | Modebt AI |
| @react-native-async-storage/async-storage | MIT | Lưu hội thoại trên máy |
| typescript | Apache-2.0 | Ngôn ngữ |
| vitest | MIT | Unit test |
| @playwright/test | Apache-2.0 | Test end-to-end |
| eslint, eslint-config-next, eslint-config-expo | MIT | Kiểm tra mã |

Danh sách đầy đủ kèm phiên bản nằm trong `package.json` và `mobile/package.json`.

## 6. Công cụ AI đã dùng

**Trong sản phẩm (OpenAI API):**
- Trợ lý AI: model cấu hình qua `OPENAI_MODEL`; bản chính thức dùng `gpt-6-luna`.
- Đọc hoá đơn: `OPENAI_VISION_MODEL`; bản chính thức dùng `gpt-6-luna`.
- Nhận giọng nói tiếng Việt: `OPENAI_TRANSCRIBE_MODEL`; mặc định `gpt-transcribe`.

**Trong quá trình phát triển:**
- **Claude Code** (Anthropic, model Claude Opus): lập kế hoạch, viết và review mã, viết test, triển khai.
- **OpenAI Codex:** viết mã song song theo từng nhánh tính năng; tạo ảnh minh hoạ và biểu tượng (công cụ tạo ảnh tích hợp).
- **OpenAI TTS** (`gpt-4o-mini-tts`) và **Whisper:** giọng đọc và phụ đề cho video giới thiệu, dựng video bằng HyperFrames.

Mọi mã do AI viết đều được rà soát và kiểm thử (unit test, e2e) trước khi đưa vào sản phẩm.
