import { redirect } from "next/navigation";

// Tính năng nhắc khách đã bỏ trên web (vẫn còn ở app iPhone qua /api/reminders).
// Giữ route cũ để link/bookmark cũ không lỗi: chuyển về danh sách khách hàng.
export default function Page() {
  redirect("/customers");
}
