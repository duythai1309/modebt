/** Canonical Vietnamese mobile number. No ownership verification is performed. */
export function normalizePhone(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const digits = value.trim().replace(/[\s.()\-]/g, "");
  const match = /^(?:0|84|\+84)([35789]\d{8})$/.exec(digits);
  return match ? `+84${match[1]}` : null;
}
export function hasPhone(
  user: { user_metadata?: Record<string, unknown> } | null | undefined,
) {
  const phone = user?.user_metadata?.modebt_phone;
  return typeof phone === "string" && normalizePhone(phone) === phone;
}
