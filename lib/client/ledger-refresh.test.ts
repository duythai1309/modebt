import { afterEach, expect, it, vi } from "vitest";
import { ledgerRefresh } from "./ledger-refresh";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("coalesces foreground events, ignores hidden tabs and cancels on unmount", async () => {
  vi.useFakeTimers();
  const doc = { visibilityState: "hidden" };
  vi.stubGlobal("document", doc);
  const load = vi.fn(async () => {});
  const query = ledgerRefresh(load);
  query.foreground();
  await vi.runAllTimersAsync();
  expect(load).not.toHaveBeenCalled();
  doc.visibilityState = "visible";
  query.foreground();
  await vi.advanceTimersByTimeAsync(50);
  query.foreground();
  await vi.runAllTimersAsync();
  expect(load).toHaveBeenCalledTimes(1);
  query.foreground();
  query.dispose();
  await vi.runAllTimersAsync();
  expect(load).toHaveBeenCalledTimes(1);
});

it("skips foreground events during a read and services later write invalidations", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("document", { visibilityState: "visible" });
  let finish!: () => void;
  const load = vi
    .fn(async () => {})
    .mockImplementationOnce(
      () =>
        new Promise<void>((r) => {
          finish = r;
        }),
    );
  const query = ledgerRefresh(load);
  const initial = query.refresh();
  query.foreground();
  finish();
  await initial;
  await vi.runAllTimersAsync();
  expect(load).toHaveBeenCalledTimes(1);
  const next = query.refresh();
  void query.refresh();
  void query.refresh();
  await next;
  expect(load).toHaveBeenCalledTimes(3);
});
