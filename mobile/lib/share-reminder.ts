import { Platform, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
type Reminder = { message: string; phone?: string | null };
export async function shareReminder(r: Reminder) {
  const payload = { title: "Lời nhắc thanh toán · Modebt", text: r.message };
  if (Platform.OS !== "web")
    return Share.share({ title: payload.title, message: r.message });
  if (typeof navigator.share === "function") {
    try {
      await navigator.share(payload);
      return;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      // Some browsers expose share but do not permit it in this context.
    }
  }
  try {
    if (!(await Clipboard.setStringAsync(r.message)))
      throw new Error("Clipboard unavailable");
    window.alert(
      "Đã sao chép lời nhắc. Dán vào Zalo hoặc tin nhắn để gửi cho khách.",
    );
  } catch {
    const phone = (r.phone ?? "").replace(/[^+\d]/g, "");
    window.location.assign(
      `sms:${phone}?body=${encodeURIComponent(r.message)}`,
    );
    window.alert("Mở tin nhắn. Kiểm tra nội dung và người nhận trước khi gửi.");
  }
}
