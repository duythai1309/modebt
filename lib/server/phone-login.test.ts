import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { loginPhone, phoneEmail } from "./phone-login";
function fixture() {
  const users = new Map<string, User>();
  const claims = new Map<string, string>();
  const shops = new Map<string, string>();
  const links = new Map<string, User>();
  function anonymous() {
    const user = {
      id: randomUUID(),
      is_anonymous: true,
      email: "",
      user_metadata: { previous: "keep" },
    } as unknown as User;
    users.set(user.id, user);
    shops.set(user.id, "sổ riêng " + user.id);
    return user;
  }
  const adminAuth = {
    getUserById: vi.fn(async (id: string) => ({
      data: { user: users.get(id) ?? null },
      error: users.has(id) ? null : { status: 404, code: "user_not_found" },
    })),
    createUser: vi.fn(
      async (attrs: { id: string; email: string; user_metadata: object }) => {
        if (
          users.has(attrs.id) ||
          [...users.values()].some((u) => u.email === attrs.email)
        )
          return { data: { user: null }, error: { code: "email_exists" } };
        const user = {
          ...attrs,
          is_anonymous: false,
          email_confirmed_at: "now",
        } as User;
        users.set(user.id, user);
        return { data: { user }, error: null };
      },
    ),
    updateUserById: vi.fn(
      async (
        id: string,
        attrs: { email: string; email_confirm: boolean; user_metadata: object },
      ) => {
        const old = users.get(id)!;
        if (
          [...users.values()].some(
            (u) => u.id !== id && u.email === attrs.email,
          )
        )
          return { data: { user: null }, error: { code: "email_exists" } };
        // Mirrors GoTrue internal/api/anonymous_test.go: email_confirm promotes.
        const user = {
          ...old,
          ...attrs,
          is_anonymous: !attrs.email_confirm,
          email_confirmed_at: "now",
        } as User;
        users.set(id, user);
        return { data: { user }, error: null };
      },
    ),
    generateLink: vi.fn(async ({ email }: { email: string }) => {
      const user = [...users.values()].find((u) => u.email === email)!;
      const token = randomUUID();
      links.set(token, user);
      return {
        data: { user, properties: { hashed_token: token } },
        error: null,
      };
    }),
  };
  const rpc = vi.fn(
    async (
      name: string,
      p: { p_phone: string; p_candidate_user_id: string | null },
    ) => {
      if (name === "modebt_phone_rate_limit")
        return { data: true, error: null };
      let id = claims.get(p.p_phone);
      if (!id) {
        const candidate = p.p_candidate_user_id;
        id =
          candidate &&
          users.has(candidate) &&
          ![...claims.values()].includes(candidate)
            ? candidate
            : randomUUID();
        claims.set(p.p_phone, id);
      }
      return { data: id, error: null };
    },
  );
  const from = vi.fn(() => {
    throw new Error("must not rewrite ledger tables");
  });
  const verifyOtp = vi.fn(async ({ token_hash }: { token_hash: string }) => {
    const user = links.get(token_hash)!;
    return {
      data: {
        session: {
          access_token: "access:" + user.id,
          refresh_token: "refresh:" + user.id,
          user,
        },
      },
      error: null as null | { code: string },
    };
  });
  const deps = (user: User | null = null) => ({
    admin: {
      auth: { admin: adminAuth },
      rpc,
      from,
    } as unknown as SupabaseClient,
    publicClient: { auth: { verifyOtp } } as unknown as SupabaseClient,
    currentUser: async () => user,
  });
  return {
    users,
    claims,
    shops,
    anonymous,
    adminAuth,
    rpc,
    from,
    verifyOtp,
    deps,
  };
}
it("preserves anonymous UUID, metadata and ledger on first link; confirmed email promotes", async () => {
  const f = fixture();
  const anon = f.anonymous();
  const before = [...f.shops];
  const tokens = await loginPhone("0912 345 678", f.deps(anon));
  expect(tokens).toEqual({
    access_token: "access:" + anon.id,
    refresh_token: "refresh:" + anon.id,
  });
  expect(f.users.get(anon.id)).toMatchObject({
    is_anonymous: false,
    email: phoneEmail("+84912345678"),
    user_metadata: { previous: "keep", modebt_phone: "+84912345678" },
  });
  expect([...f.shops]).toEqual(before);
  expect(f.from).not.toHaveBeenCalled();
  expect(f.adminAuth.updateUserById).toHaveBeenCalledWith(
    anon.id,
    expect.objectContaining({ email_confirm: true }),
  );
});
it("same normalized phone on another device gets same UUID, never merges its anonymous ledger", async () => {
  const f = fixture();
  const a = f.anonymous(),
    b = f.anonymous();
  const first = await loginPhone("0912345678", f.deps(a));
  const before = [...f.shops];
  expect(await loginPhone("+84 912 345 678", f.deps(b))).toEqual(first);
  expect(f.users.get(b.id)?.is_anonymous).toBe(true);
  expect([...f.shops]).toEqual(before);
});
it("concurrent same phone from two anonymous users has exactly one immutable account", async () => {
  const f = fixture();
  const a = f.anonymous(),
    b = f.anonymous();
  const [x, y] = await Promise.all([
    loginPhone("0912345678", f.deps(a)),
    loginPhone("84912345678", f.deps(b)),
  ]);
  expect(x).toEqual(y);
  expect(f.claims.size).toBe(1);
  expect([a.id, b.id]).toContain(f.claims.get("+84912345678"));
  expect(f.shops.size).toBe(2);
});
it("concurrent two phones from one anonymous user never overwrite the first email/metadata", async () => {
  const f = fixture();
  const a = f.anonymous();
  const [x, y] = await Promise.all([
    loginPhone("0912345678", f.deps(a)),
    loginPhone("0987654321", f.deps(a)),
  ]);
  expect(x.access_token).not.toBe(y.access_token);
  expect(new Set(f.claims.values()).size).toBe(2);
  expect([...f.claims.values()]).toContain(a.id);
  for (const [phone, id] of f.claims)
    expect(f.users.get(id)).toMatchObject({
      email: phoneEmail(phone),
      user_metadata: { modebt_phone: phone },
      is_anonymous: false,
    });
  expect(f.shops.get(a.id)).toContain("sổ riêng");
});
it.each(["create", "update", "generate", "verify"])(
  "failure after reservation at %s retries same UUID without getting stuck",
  async (stage) => {
    const f = fixture();
    const anon = stage === "create" ? null : f.anonymous();
    if (stage === "create")
      f.adminAuth.createUser.mockResolvedValueOnce({
        data: { user: null },
        error: { code: "offline" },
      });
    if (stage === "update")
      f.adminAuth.updateUserById.mockResolvedValueOnce({
        data: { user: null },
        error: { code: "offline" },
      });
    if (stage === "generate")
      f.adminAuth.generateLink.mockResolvedValueOnce({
        data: { user: null, properties: null },
        error: { code: "offline" },
      } as never);
    if (stage === "verify")
      f.verifyOtp.mockResolvedValueOnce({
        data: { session: null },
        error: { code: "network_error" },
      } as never);
    await expect(loginPhone("0912345678", f.deps(anon))).rejects.toMatchObject({
      status: 503,
    });
    const reserved = f.claims.get("+84912345678");
    const result = await loginPhone("0912345678", f.deps(anon));
    expect(result.access_token).toBe("access:" + reserved);
    expect(f.claims.size).toBe(1);
  },
);
it("retries invalidated links and refuses a session that is still anonymous", async () => {
  const f = fixture();
  f.verifyOtp.mockResolvedValueOnce({
    data: { session: null },
    error: { code: "otp_expired" },
  } as never);
  await loginPhone("0912345678", f.deps());
  expect(f.verifyOtp).toHaveBeenCalledTimes(2);
  f.verifyOtp.mockImplementationOnce(async ({ token_hash }) => {
    const original = await f.verifyOtp.getMockImplementation()!({ token_hash });
    return {
      ...original,
      data: {
        session: {
          ...original.data.session,
          user: { ...original.data.session.user, is_anonymous: true },
        },
      },
    };
  });
  await expect(loginPhone("0912345678", f.deps())).rejects.toMatchObject({
    status: 503,
  });
});
it("invalid input/rate limit fails before claiming or changing users", async () => {
  const f = fixture();
  await expect(loginPhone("abc", f.deps())).rejects.toMatchObject({
    status: 400,
  });
  expect(f.rpc).not.toHaveBeenCalled();
  f.rpc.mockResolvedValueOnce({ data: false, error: null } as never);
  await expect(loginPhone("0912345678", f.deps())).rejects.toMatchObject({
    status: 429,
  });
  expect(f.claims.size).toBe(0);
  expect(f.adminAuth.generateLink).not.toHaveBeenCalled();
});

it("legacy authenticated email preserves UUID, email and ledger; another device opens the same account", async () => {
  const f = fixture();
  const anon = f.anonymous();
  const legacy = {
    ...anon,
    is_anonymous: false,
    email: "owner@example.test",
    email_confirmed_at: "confirmed",
  } as User;
  f.users.set(legacy.id, legacy);
  const before = [...f.shops];
  const first = await loginPhone("0912345678", f.deps(legacy));
  expect(first.access_token).toBe("access:" + legacy.id);
  expect(f.users.get(legacy.id)).toMatchObject({
    email: "owner@example.test",
    is_anonymous: false,
    user_metadata: { previous: "keep", modebt_phone: "+84912345678" },
  });
  expect(f.adminAuth.generateLink).toHaveBeenLastCalledWith({
    type: "magiclink",
    email: "owner@example.test",
  });
  expect(await loginPhone("+84912345678", f.deps())).toEqual(first);
  expect([...f.shops]).toEqual(before);
  expect(f.from).not.toHaveBeenCalled();
});
it("an authenticated account already bound to a phone cannot be claimed by a second phone", async () => {
  const f = fixture();
  const old = f.anonymous();
  await loginPhone("0912345678", f.deps(old));
  const linked = f.users.get(old.id)!;
  const next = await loginPhone("0987654321", f.deps(linked));
  expect(next.access_token).not.toBe("access:" + old.id);
  expect(f.users.get(old.id)?.user_metadata.modebt_phone).toBe("+84912345678");
  expect(f.users.get(old.id)?.email).toBe(phoneEmail("+84912345678"));
});
