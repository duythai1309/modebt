import { expect, it, vi } from "vitest";
import { observeKeyboard } from "./keyboard";
const native = vi.hoisted(() => ({
  OS: "ios", visible: false,
  handlers: new Map<string, () => void>(),
  removed: [] as string[],
}));
vi.mock("react-native", () => ({
  Platform: native,
  Keyboard: {
    isVisible: () => native.visible,
    addListener: (name: string, fn: () => void) => {
      native.handlers.set(name, fn);
      return { remove: () => { native.handlers.delete(name); native.removed.push(name); } };
    },
  },
}));
it.each(["ios", "android"])("hides custom tabs on %s keyboard show and restores on hide", (os) => {
  native.OS = os; native.visible = true;
  const change = vi.fn();
  const stop = observeKeyboard(change);
  expect(change).toHaveBeenLastCalledWith(true);
  const prefix = os === "ios" ? "keyboardWill" : "keyboardDid";
  native.handlers.get(prefix + "Hide")!();
  expect(change).toHaveBeenLastCalledWith(false);
  native.handlers.get(prefix + "Show")!();
  expect(change).toHaveBeenLastCalledWith(true);
  stop();
  expect(native.handlers.size).toBe(0);
});
