import { Copy, MessageCircle, MessageSquare } from "lucide-react";
import { useState } from "react";
import type { Tone, Channel } from "@/lib/contracts";
import {
  readLastReminder,
  rememberReminder,
  within24Hours,
} from "@/lib/client/reminders";
import { api } from "@/lib/client/api";
export function SendButtons({
  id,
  phone,
  customerName,
  tone,
  message,
  disabled,
}: {
  id: string;
  phone: string | null;
  customerName: string;
  tone: Tone;
  message: string;
  disabled: boolean;
}) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(channel: Channel) {
    if (
      within24Hours(readLastReminder(id)) &&
      !window.confirm(`Bạn vừa nhắc ${customerName} hôm nay, vẫn gửi?`)
    )
      return;
    setBusy(true);
    try {
      if (channel === "copy" || channel === "zalo") {
        await navigator.clipboard.writeText(message);
        if (channel === "zalo" && phone)
          window.open(
            `https://zalo.me/${phone}`,
            "_blank",
            "noopener,noreferrer",
          );
        setStatus(
          channel === "zalo" ? "Đã chép, dán vào Zalo" : "Đã sao chép lời nhắc",
        );
      } else {
        window.location.assign(
          `sms:${phone ?? ""}?&body=${encodeURIComponent(message)}`,
        );
        setStatus("Đã mở trình soạn SMS");
      }
      rememberReminder(id, channel);
      try {
        await api.logReminder({ customerId: id, tone, channel, message });
      } catch {
        setStatus(
          (previous) => `${previous}. Chưa lưu được nhật ký trên máy chủ.`,
        );
      }
    } catch {
      setStatus(
        "Chưa chia sẻ được. Bạn có thể chọn và sao chép nội dung phía trên.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="send-actions">
        {(
          [
            ["zalo", "Mở Zalo để gửi"],
            ["sms", "Mở tin nhắn"],
            ["copy", "Sao chép"],
          ] as const
        ).map(([channel, label]) => (
          <button
            key={channel}
            className={
              channel === "zalo"
                ? "zalo-button"
                : channel === "sms"
                  ? "primary"
                  : "copy-button"
            }
            disabled={disabled || busy || !message.trim()}
            onClick={() => send(channel)}
          >
            {channel === "copy" ? (
              <Copy size={21} />
            ) : channel === "sms" ? (
              <MessageSquare size={21} />
            ) : (
              <MessageCircle size={21} />
            )}{" "}
            {label}
          </button>
        ))}
      </div>
      <p role="status">{status}</p>
    </>
  );
}
