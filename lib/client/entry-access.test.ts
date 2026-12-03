import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LedgerContext } from "./LedgerContext";
import { EntrySheet } from "@/components/customer/EntrySheet";

afterEach(() => vi.unstubAllGlobals());
describe("read-only entry screens", () => {
  const kind = "purchase";
  {
    it(`${kind}: blocks voice, adding parties, and saving for viewers`, () => {
      // Node renderer has no DOM effects; no API request is made.
      vi.stubGlobal("React", React);
      const html = renderToStaticMarkup(
        React.createElement(
          LedgerContext.Provider,
          {
            value: {
              canWrite: false,
              openEntry: vi.fn(),
              openQuick: vi.fn(),
              notify: vi.fn(),
            },
          },
          React.createElement(EntrySheet, {
            kind,
            onClose: vi.fn(),
            onSaved: vi.fn(),
          }),
        ),
      );
      expect(html).toContain("Bạn chỉ có quyền xem sổ");
      expect(html).toMatch(/data-testid="entry-voice"[^>]*disabled=""/);
      expect(html).toMatch(/data-testid="entry-save"[^>]*disabled=""/);
      expect(html).toMatch(/class="text-button"[^>]*disabled=""/);
    });
  }
});
