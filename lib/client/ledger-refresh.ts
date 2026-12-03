// One controller per mounted ledger query. Explicit writes must re-read even
// when an older read is in flight; foreground notifications can share that read.
export function ledgerRefresh(load: () => Promise<void>) {
  let pending: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  let active = true;

  function refresh(): Promise<void> {
    clearTimeout(timer);
    if (!active) return Promise.resolve();
    dirty = true;
    if (!pending) {
      pending = (async () => {
        try {
          while (active && dirty) {
            dirty = false;
            await load();
          }
        } finally {
          pending = undefined;
        }
      })();
    }
    return pending;
  }
  function foreground() {
    if (!active || pending || document.visibilityState !== "visible") return;
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
  }
  return {
    refresh,
    foreground,
    dispose() {
      active = false;
      clearTimeout(timer);
    },
  };
}
