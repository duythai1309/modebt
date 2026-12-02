import { Platform } from "react-native";
import { createApi } from "./api";
import { token } from "./session";
import { mock } from "./mock";
export const MOCK = process.env.EXPO_PUBLIC_MOCK === "1";
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "web" && typeof window !== "undefined"
    ? window.location.origin
    : "https://tomorrow.io.vn");
// /ai chạy cùng tên miền với sổ web: nếu trình duyệt đã có phiên web (cookie) thì dùng chung sổ đó,
// gửi request không kèm Bearer để server đọc cookie. Không có phiên web → phiên ẩn danh riêng như cũ.
let webCookie: Promise<boolean> | null = null;
export function sharesWebSession(fetcher: typeof fetch = fetch) {
  if (
    Platform.OS !== "web" ||
    typeof window === "undefined" ||
    API_URL !== window.location.origin
  )
    return Promise.resolve(false);
  webCookie ??= fetcher(`${API_URL}/api/shop`, { credentials: "same-origin" })
    .then((r) => r.ok)
    .catch(() => false);
  return webCookie;
}
export async function apiToken() {
  return (await sharesWebSession()) ? "" : token();
}
export const api = MOCK ? mock : createApi(API_URL, apiToken);
