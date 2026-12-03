"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { PageContext } from "@/lib/contracts";
import {
  extractMain,
  routeContext,
  sanitizeContext,
} from "@/lib/client/page-context";

type Registration = Partial<Omit<PageContext, "path" | "selection">>;
type Reader = () => Registration;
const Registry = createContext<Map<symbol, Reader> | null>(null);
export function PageContextProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [registry] = useState(() => new Map<symbol, Reader>());
  return <Registry.Provider value={registry}>{children}</Registry.Provider>;
}
// Pages may register structured values without changing their layout. Readers are
// evaluated at send time so filters, selection and asynchronous data stay current.
export function usePageContext(
  registration?: Registration,
  scope?: React.RefObject<HTMLElement | null>,
) {
  const registry = useContext(Registry);
  useEffect(() => {
    if (!registry || !registration) return;
    const key = Symbol();
    registry.set(key, () =>
      scope && !scope.current?.checkVisibility() ? {} : registration,
    );
    return () => {
      registry.delete(key);
    };
  });
  return useCallback(
    (selection?: string): PageContext => {
      const path = window.location.pathname;
      const main =
        Array.from(document.querySelectorAll<HTMLElement>("main")).find((m) =>
          m.checkVisibility(),
        ) ?? null;
      const base = routeContext(path);
      const view: Record<string, string> = {};
      main
        ?.querySelectorAll<HTMLElement>(
          '[aria-selected="true"],[aria-pressed="true"],select',
        )
        .forEach((el, i) => {
          if (el.checkVisibility())
            view[`filter${i}`] =
              el instanceof HTMLSelectElement
                ? (el.selectedOptions[0]?.text ?? "")
                : el.innerText;
        });
      let context: PageContext = {
        ...base,
        title:
          (base.kind === "overview"
            ? undefined
            : Array.from(main?.querySelectorAll<HTMLElement>("h1") ?? []).find(
                (el) => el.checkVisibility(),
              )?.textContent) ?? base.title,
        summary: extractMain(main),
        view,
      };
      for (const read of registry?.values() ?? []) {
        const registered = read();
        context = {
          ...context,
          ...registered,
          view: { ...context.view, ...registered.view },
        };
      }
      // Route identity always wins over stale registrations from retained pages.
      context = {
        ...context,
        path: base.path,
        kind: base.kind,
        partyId: base.partyId,
      };
      return sanitizeContext({
        ...context,
        ...(selection ? { selection } : {}),
      });
    },
    [registry],
  );
}
