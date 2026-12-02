export type AccountIdentity = {
  id: string;
  email: string | null;
  isAnonymous: boolean;
  source: "cookie" | "local";
};
export function chooseIdentity(
  cookie: AccountIdentity | null,
  local: AccountIdentity | null,
) {
  if (cookie && !cookie.isAnonymous) return cookie;
  if (local && !local.isAnonymous) return local;
  return cookie ?? local;
}
