/** Browsers do not consistently expose recorder metering. Decorative only. */
export function webVoiceLevel(tick: number) {
  return 0.35 + 0.16 * Math.sin(tick * 1.7);
}
export function webMicError(userAgent: string) {
  const browser =
    /safari/i.test(userAgent) && !/chrome|crios|android/i.test(userAgent)
      ? "Safari"
      : "Trình duyệt";
  return `${browser} chưa cho dùng micrô. Cho phép micrô trong cài đặt trang web rồi thử lại, hoặc nhập bằng tay. Trang cần mở bằng HTTPS.`;
}
