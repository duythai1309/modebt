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
  focusLabel,
  windowContext,
} from "@/lib/client/page-context";

type Registration = Partial<Omit<PageContext, "path" | "selection">>;
type Reader = () => Registration;
const Registry = createContext<{
  pages: Map<symbol, Reader>;
  focus: { path: string; element: HTMLElement | null };
} | null>(null);
export function PageContextProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [registry] = useState(() => ({
    pages: new Map<symbol, Reader>(),
    focus: { path: "", element: null as HTMLElement | null },
  }));
  useEffect(() => {
    const track = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest?.(".moni-widget")) return;
      registry.focus = {
        path: window.location.pathname,
        element: target,
      };
    };
    document.addEventListener("focusin", track);
    return () => document.removeEventListener("focusin", track);
  }, [registry]);
  return <Registry.Provider value={registry}>{children}</Registry.Provider>;
}
// Pages may register structured values without changing their layout. Readers are
// evaluated at send time so filters, selection and asynchronous data stay current.
export function usePageContext(
  registration?: Registration | Reader,
  scope?: React.RefObject<HTMLElement | null>,
) {
  const registry = useContext(Registry);
  useEffect(() => {
    if (!registry || !registration) return;
    const key = Symbol();
    registry.pages.set(key, () =>
      scope && !scope.current?.checkVisibility()
        ? {}
        : typeof registration === "function"
          ? registration()
          : registration,
    );
    return () => {
      registry.pages.delete(key);
    };
  });
  return useCallback(
    (selection?: string, includeWindow = true): PageContext => {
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
      for (const read of registry?.pages.values() ?? []) {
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
        ...(includeWindow
          ? {
              window: windowContext(
                main,
                registry?.focus.path === path &&
                  registry.focus.element?.isConnected &&
                  registry.focus.element.checkVisibility()
                  ? focusLabel(registry.focus.element)
                  : "",
                base.partyId ?? undefined,
              ),
            }
          : {}),
      });
    },
    [registry],
  );
}
