import { HttpError } from "./http";
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    throw new HttpError(403, "Yêu cầu đăng nhập không hợp lệ.");
}
