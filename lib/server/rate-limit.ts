import { HttpError } from "./http";

// Per-process fixed windows. Expired users are removed to bound retention.
export function createRateLimit(limit: number, windowMs: number) {
  const users = new Map<string, { count: number; expires: number }>();
  return (userId: string, now = Date.now()) => {
    for (const [id, value] of users) if (value.expires <= now) users.delete(id);
    const value = users.get(userId) ?? { count: 0, expires: now + windowMs };
    if (value.count >= limit)
      throw new HttpError(
        429,
        `Bạn đã dùng ${limit} lượt trong một giờ. Vui lòng thử lại sau.`,
      );
    value.count++;
    users.set(userId, value);
  };
}
export const limitTranscription = createRateLimit(30, 60 * 60 * 1000);
