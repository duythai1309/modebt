/** Coalesce focus/visibility/local writes; never overlap a load for one subscriber. */
export function subscribeLedgerRefresh(
  refresh: () => Promise<unknown>,
  win: Window = window,
  doc: Document = document,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let dirty = false;
  let disposed = false;
  const schedule = () => {
    if (disposed || doc.visibilityState === "hidden") return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(run, 150);
  };
  const run = async () => {
    if (disposed || busy || doc.visibilityState === "hidden") return;
    busy = true;
    dirty = false;
    try {
      await refresh();
    } catch {
      /* useLoad owns its error state. */
    } finally {
      busy = false;
      if (!disposed && dirty) schedule();
    }
  };
  win.addEventListener("ledger-updated", schedule);
  win.addEventListener("focus", schedule);
  doc.addEventListener("visibilitychange", schedule);
  return () => {
    disposed = true;
    clearTimeout(timer);
    win.removeEventListener("ledger-updated", schedule);
    win.removeEventListener("focus", schedule);
    doc.removeEventListener("visibilitychange", schedule);
  };
}
