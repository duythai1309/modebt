# Brief: bỏ đăng nhập + giao diện theo màu MoMo (2026-11-28)

Đã duyệt với người dùng. Đọc kèm spec `docs/specs/2026-11-28-so-no-design.md` và `lib/contracts.ts`.
Global Constraints của plan cũ vẫn áp dụng (tiền là số nguyên VND, tiếng Việt, ≥16px, nút ≥44px, 360px, Next 16: đọc `node_modules/next/dist/docs`).

## Mục tiêu
1. Không cần đăng nhập/đăng ký: mở app là dùng được. Mỗi trình duyệt có sổ riêng qua **Supabase anonymous sign-in** (lead đã bật trong dashboard). RLS giữ nguyên (user ẩn danh có role `authenticated`).
2. Lần đầu (sổ trống): màn chào với 2 lựa chọn "Bắt đầu sổ mới" và "Xem thử với dữ liệu mẫu" (gọi `POST /api/demo/seed`).
3. Giao diện mới theo nhận diện màu MoMo, thân thiện, giống cảm giác app MoMo. **Không dùng logo, tên hay hình ảnh của MoMo**; tên app vẫn là "Sổ Nợ"; chân trang ghi "Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo".

## Track A (pane backend, worktree ~/so-no-a, branch track-a)
- `proxy.ts`: không redirect trang về `/login` nữa (chỉ refresh session). API vẫn trả 401 khi không có session. Giữ `/login`, `/auth/callback` hoạt động nhưng không bắt buộc.
- Tách dữ liệu mẫu của `scripts/seed.ts` ra `lib/server/demo-data.ts` (thuần, có test): `demoCustomers(now: Date)` trả danh sách khách + entries + promises tương đối theo `now` (để tuổi nợ/rủi ro luôn đúng: Chị Lan vừa, Anh Tuấn cao, Cô Hoa thấp, Em Minh 0đ, Chú Bảy cao, Bác Năm thấp). `scripts/seed.ts` dùng lại hàm này.
- `POST /api/demo/seed` (contract đã có): dùng session của người gọi (`requireShop`), chỉ chạy khi tiệm chưa có khách nào (ngược lại 409 `{error:"Sổ đã có khách"}`), đặt tên tiệm "Tạp hóa Cô Ba" + thông tin ngân hàng mẫu nếu tiệm chưa có, insert bằng client của người gọi (RLS), trả `{created}`.
- Test: demo-data (số khách, mức rủi ro dự kiến bằng `riskScore`), route trả 409 khi đã có khách (fake supabase).
- Có `.env.local` thật trong worktree: được phép chạy thử với Supabase thật bằng user ẩn danh (`signInAnonymously`) trên cổng 3102. Không xóa dữ liệu người khác, không apply migration.
- Commit từng phần; cuối cùng `npm test`, `npx tsc --noEmit`, `npm run lint`, báo cáo `docs/track-a-report.md` (thêm mục mới).

## Track B (pane giao diện, worktree ~/so-no-b, branch track-b)
- **Phiên ẩn danh:** `components/SessionGate.tsx` (client) bọc app trong layout: nếu chưa có session thì `auth().auth.signInAnonymously()`, hiện màn chờ ngắn; lỗi thì hiện nút "Thử lại". Mock mode bỏ qua. Không có link/nút đăng nhập trong UI.
- **Màn chào (sổ trống):** minh họa bằng CSS/emoji, 2 nút "Bắt đầu sổ mới" / "Xem thử với dữ liệu mẫu" (`api.seedDemo()` → reload danh sách). Thêm `seedDemo` vào `lib/client/api.ts` + mock.
- **Màu (CSS variables trong globals.css):** `--brand:#A50064` (chính), `--brand-2:#D82D8B` (nhấn), gradient đầu trang `linear-gradient(135deg,#A50064,#D82D8B)`, `--brand-tint:#FDF2F8` (nền nhạt/chip), `--bg:#F4F4F6`, `--surface:#FFFFFF`, `--text:#1F1F23`, `--muted:#6B6B76`, `--debt:#E0412F`, `--paid:#16A34A`, `--warn:#F59E0B`. Bo góc 16px thẻ, 12px nút, bóng nhẹ. Font hệ thống (`-apple-system, "SF Pro Text", Roboto, "Segoe UI"`), số tiền dùng `font-variant-numeric: tabular-nums`.
- **Icon:** cài `lucide-react`.
- **Trang chủ:** dải header gradient hồng tím chứa tên tiệm, "Đang cho nợ" số lớn trắng + nút mắt ẩn/hiện số; thẻ trắng nổi lên đè mép header chứa lưới 4 nút tròn có icon: Ghi nợ, Nhận tiền, Nhắc nợ, Báo cáo. Bên dưới: ô tìm kiếm bo tròn, chip sắp xếp, danh sách khách dạng thẻ (avatar tròn chữ cái đầu trên nền brand-tint, tên, "từ 12/11", số nợ đậm màu debt, nhãn rủi ro dạng pill).
- **Thanh tab dưới:** Sổ nợ · Báo cáo · [nút tròn nổi giữa, gradient, icon micro: "Ghi nhanh"] · Khách hàng(=trang chủ cuộn tới danh sách hoặc bỏ) · Cài đặt. Nút giữa mở sheet ghi nhanh (giọng nói/chữ) đã có.
- **Ghi nợ / Nhận tiền:** bottom sheet bo góc trên, bàn phím số lớn tự vẽ (3×4, có 000), chip +10k +20k +50k +100k, chọn khách nếu mở từ trang chủ; lưu xong toast có "Hoàn tác".
- **Trang khách:** header gradient với avatar, tên, số dư lớn; hàng nút Ghi nợ/Nhận tiền/Nhắc/Hẹn trả; timeline nhóm theo ngày dạng thẻ.
- **Nhắc nợ:** chọn giọng bằng segmented control; xem trước dạng bong bóng chat; nút Zalo (xanh Zalo #0068FF) và SMS lớn.
- **Trang khách xem sổ `/s/[token]`:** header gradient tên tiệm, thẻ số còn nợ, thẻ VietQR to ở trên, nút "Sao chép số tài khoản", lịch sử bên dưới.
- **Báo cáo, Cài đặt:** cùng ngôn ngữ thiết kế (thẻ, icon).
- Trạng thái rỗng/lỗi/đang tải đẹp (skeleton). Chuyển động nhẹ (transition 150–200ms), tôn trọng `prefers-reduced-motion`.
- Cập nhật e2e (mock) cho luồng mới (màn chào → dữ liệu mẫu → ghi nợ → nhắc → xem sổ) và chụp lại `docs/screens/*.png` ở 360×780.
- Commit từng phần; cuối cùng tsc / lint / e2e, báo cáo `docs/track-b-report.md` (thêm mục mới).
