"use client";
import { useLayoutEffect, useRef, useState } from "react";
import "./balanced.css";

export type Filler = { key: string; node: React.ReactNode };

/**
 * Two columns whose extra "filler" cards are placed, one by one, into whichever
 * column is currently shorter, so neither side leaves a big empty gap whatever
 * the amount of data. Below `wideQuery` the columns stack and fillers go last.
 */
export function BalancedColumns({
  left,
  right,
  fillers,
  className,
  leftClassName,
  rightClassName,
  wideQuery = "(min-width: 1101px)",
}: {
  left: React.ReactNode;
  right: React.ReactNode;
  fillers: Filler[];
  className: string;
  leftClassName: string;
  rightClassName: string;
  wideQuery?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const leftBase = useRef<HTMLDivElement>(null);
  const rightBase = useRef<HTMLDivElement>(null);
  const fillerEls = useRef(new Map<string, HTMLDivElement>());
  const [side, setSide] = useState<Record<string, "L" | "R">>({});
  const keys = fillers.map((f) => f.key).join("|");

  useLayoutEffect(() => {
    const decide = () => {
      const wide = window.matchMedia(wideQuery).matches;
      // Measure natural heights: stretching is switched off while reading.
      box.current?.classList.add("bc-measuring");
      const baseL = leftBase.current?.offsetHeight ?? 0;
      const baseR = rightBase.current?.offsetHeight ?? 0;
      const list = keys ? keys.split("|") : [];
      const hs = list.map(
        (k) => (fillerEls.current.get(k)?.offsetHeight ?? 0) + 16,
      );
      const next: Record<string, "L" | "R"> = {};
      box.current?.classList.remove("bc-measuring");
      if (!wide) {
        list.forEach((k) => (next[k] = "R"));
      } else {
        // Few fillers: try every split and keep the most even one.
        let best = 0;
        let bestDiff = Infinity;
        for (let mask = 0; mask < 1 << list.length; mask++) {
          let hl = baseL;
          let hr = baseR;
          hs.forEach((h, i) => (mask & (1 << i) ? (hl += h) : (hr += h)));
          const diff = Math.abs(hl - hr);
          if (diff < bestDiff - 1) {
            bestDiff = diff;
            best = mask;
          }
        }
        list.forEach((k, i) => (next[k] = best & (1 << i) ? "L" : "R"));
      }
      setSide((prev) =>
        Object.keys(next).every((k) => prev[k] === next[k]) &&
        Object.keys(prev).length === Object.keys(next).length
          ? prev
          : next,
      );
    };
    decide();
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(decide);
    };
    // The wrappers and the last card of each column are stretched to the
    // row height on wide screens, so their own size does not change when
    // their content shrinks (e.g. Danh sách → Lịch). Watch the unstretched
    // content one level further in, and any DOM change, instead.
    const ro = new ResizeObserver(schedule);
    const watch = () => {
      ro.disconnect();
      const roots = [leftBase.current, rightBase.current];
      fillerEls.current.forEach((el) => roots.push(el));
      roots.forEach((root) => {
        if (!root) return;
        ro.observe(root);
        for (const card of Array.from(root.children)) {
          ro.observe(card);
          for (const inner of Array.from(card.children)) ro.observe(inner);
        }
      });
    };
    watch();
    const mo = new MutationObserver(() => {
      watch();
      schedule();
    });
    if (box.current)
      mo.observe(box.current, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [keys, wideQuery, side]);

  const place = (s: "L" | "R") =>
    fillers
      .filter((f) => (side[f.key] ?? "R") === s)
      .map((f) => (
        <div
          key={f.key}
          className="bc-filler"
          ref={(el) => {
            if (el) fillerEls.current.set(f.key, el);
            else fillerEls.current.delete(f.key);
          }}
        >
          {f.node}
        </div>
      ));

  return (
    <div className={className + " bc-row"} ref={box}>
      <div className={leftClassName + " bc-col-stretch"}>
        <div ref={leftBase} className="bc-base">
          {left}
        </div>
        {place("L")}
      </div>
      <div className={rightClassName + " bc-col-stretch"}>
        <div ref={rightBase} className="bc-base">
          {right}
        </div>
        {place("R")}
      </div>
    </div>
  );
}
