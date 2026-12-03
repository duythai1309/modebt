import { Platform } from "react-native";
import { createApi } from "./api";
import { peekSession, token } from "./session";
import { chooseIdentity, type AccountIdentity } from "./session-choice";
import { mock } from "./mock";
// The loopback PWA suite exercises the HTTP client against intercepted fixtures.
const httpFixture =
  process.env.EXPO_PUBLIC_MOCK_TRANSPORT === "http" &&
  typeof window !== "undefined" &&
  window.location?.hostname === "127.0.0.1";
export const MOCK = process.env.EXPO_PUBLIC_MOCK === "1" && !httpFixture;
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "web" && typeof window !== "undefined"
    ? window.location.origin
    : "https://tomorrow.io.vn");
let cookiePending: Promise<AccountIdentity | null> | null = null;
let identity: AccountIdentity | null = null;
const listeners = new Set<() => void>();
export const accountIdentity = () => identity;
export function subscribeIdentity(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function setIdentity(next: AccountIdentity | null) {
  if (JSON.stringify(identity) !== JSON.stringify(next)) {
    identity = next;
    listeners.forEach((fn) => fn());
  }
}
export function cookieIdentity(
  fetcher: typeof fetch = fetch,
  force = false,
): Promise<AccountIdentity | null> {
  if (
    Platform.OS !== "web" ||
    typeof window === "undefined" ||
    API_URL !== window.location.origin
  )
    return Promise.resolve(null);
  if (cookiePending && !force) return cookiePending;
  const pending = fetcher(`${API_URL}/api/session`, {
    credentials: "same-origin",
    cache: "no-store",
  })
    .then(async (r) => {
      if (r.status === 401) return null;
      if (!r.ok) throw new Error();
      const v = await r.json();
      if (typeof v.id !== "string" || typeof v.isAnonymous !== "boolean")
        throw new Error();
      return { ...v, source: "cookie" as const };
    })
    .catch(() => {
      throw new Error("Chưa kết nối được. Bạn kiểm tra mạng rồi thử lại nhé.");
    })
    .finally(() => {
      if (cookiePending === pending) cookiePending = null;
    });
  cookiePending = pending;
  return pending;
}
export async function sharesWebSession(fetcher: typeof fetch = fetch) {
  return !!(await cookieIdentity(fetcher));
}
export async function apiToken(force = false) {
  const cookie = await cookieIdentity(fetch, force);
  if (cookie && !cookie.isAnonymous) {
    setIdentity(cookie);
    return "";
  }
  const session = await peekSession();
  const local: AccountIdentity | null = session
    ? {
        id: session.user.id,
        email: session.user.email ?? null,
        isAnonymous: session.user.is_anonymous === true,
        source: "local",
      }
    : null;
  const next = chooseIdentity(cookie, local);
  setIdentity(next);
  if (!next) throw new Error(NEED_LOGIN);
  return next.source === "cookie" ? "" : await token();
}
/** First visit on this device: not a failure, the app shows the "vào sổ" screen. */
export const NEED_LOGIN =
  "Bạn đăng nhập để mở sổ, hoặc chọn dùng sổ tạm trên máy này.";
export const api = MOCK ? mock : createApi(API_URL, apiToken);
