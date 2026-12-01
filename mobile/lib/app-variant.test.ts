import { afterEach, expect, it, vi } from "vitest";
import configure from "../app.config";
import base from "../app.json";
import type { ConfigContext } from "expo/config";
afterEach(() => vi.unstubAllEnvs());
const context = { config: base.expo } as unknown as ConfigContext;
it("classic configuration retains existing identity and assets", () => {
  vi.stubEnv("EXPO_PUBLIC_APP_VARIANT", ""); const c = configure(context);
  expect(c.name).toBe("Modebt"); expect(c.ios?.bundleIdentifier).toBe("vn.modebt.app"); expect(c.scheme).toBe("modebt"); expect(c.icon).toBe(base.expo.icon);
});
it("AI configuration has its own name/bundle/scheme with the existing assets", () => {
  vi.stubEnv("EXPO_PUBLIC_APP_VARIANT", "ai"); const c = configure(context);
  expect(c.name).toBe("Modebt AI"); expect(c.ios?.bundleIdentifier).toBe("com.duythai201.modebt.ai"); expect(c.scheme).toBe("modebtai"); expect(c.icon).toBe(base.expo.icon);
});
