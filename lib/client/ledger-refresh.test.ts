import { afterEach, expect, it, vi } from "vitest";
import { subscribeLedgerRefresh } from "./ledger-refresh";
afterEach(() => vi.useRealTimers());
it("coalesces focus/visibility, ignores hidden tab and cleans up", async () => {
  vi.useFakeTimers();
  const win = new EventTarget(),
    doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const refresh = vi.fn().mockResolvedValue(undefined);
  const stop = subscribeLedgerRefresh(
    refresh,
    win as Window,
    doc as unknown as Document,
  );
  win.dispatchEvent(new Event("focus"));
  doc.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(200);
  expect(refresh).toHaveBeenCalledOnce();
  doc.visibilityState = "hidden";
  win.dispatchEvent(new Event("focus"));
  await vi.advanceTimersByTimeAsync(200);
  expect(refresh).toHaveBeenCalledOnce();
  doc.visibilityState = "visible";
  doc.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(200);
  expect(refresh).toHaveBeenCalledTimes(2);
  stop();
  win.dispatchEvent(new Event("ledger-updated"));
  await vi.advanceTimersByTimeAsync(200);
  expect(refresh).toHaveBeenCalledTimes(2);
});
it("never overlaps loads and follows up writes received during an in-flight refresh", async () => {
  vi.useFakeTimers();
  const win = new EventTarget(),
    doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let done!: () => void;
  const refresh = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<void>((r) => {
          done = r;
        }),
    )
    .mockResolvedValue(undefined);
  const stop = subscribeLedgerRefresh(
    refresh,
    win as Window,
    doc as unknown as Document,
  );
  win.dispatchEvent(new Event("focus"));
  await vi.advanceTimersByTimeAsync(200);
  win.dispatchEvent(new Event("ledger-updated"));
  await vi.advanceTimersByTimeAsync(200);
  expect(refresh).toHaveBeenCalledOnce();
  done();
  await vi.advanceTimersByTimeAsync(200);
  expect(refresh).toHaveBeenCalledTimes(2);
  stop();
});
