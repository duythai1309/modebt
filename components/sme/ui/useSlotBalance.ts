"use client";
import { useLayoutEffect, useRef, useState } from "react";

export type Side = "L" | "R";

/**
 * Hai cột (trái: bảng danh sách, phải: chi tiết). Các card "filler" có ích
 * (`data-fill="<key>"`) được đặt vào cột đang ngắn hơn: bên trái thì render qua
 * portal vào ô chờ `data-slot="<key>"`, bên phải thì để nguyên chỗ. Không kéo
 * giãn card nào. Chiều cao đo trên phần tử tự nhiên và đo lại khi DOM đổi
 * (đổi lọc, chọn khách, xem thêm) hoặc khi đổi kích thước.
 *
 * Gốc đo: `[data-balance-base="left"]` và `[data-balance-base="right"]` trong `box`.
 */
export function useSlotBalance({
  keys,
  wideQuery = "(min-width: 1101px)",
  gap = 16,
  movePenalty = 8,
  switchPenalty = 48,
}: {
  keys: string[];
  wideQuery?: string;
  gap?: number;
  /** Ưu tiên để card ở cột phải khi hai cách chia gần bằng nhau. */
  movePenalty?: number;
  /** Chống lật qua lại: đổi cột chỉ khi lợi hơn hẳn (hai cột rộng khác nhau). */
  switchPenalty?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [sides, setSides] = useState<Record<string, Side>>({});
  const [slots, setSlots] = useState<Record<string, HTMLElement>>({});
  const sig = keys.join("|");

  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    const list = sig ? sig.split("|") : [];
    const findSlots = () => {
      const next: Record<string, HTMLElement> = {};
      root
        .querySelectorAll<HTMLElement>("[data-slot]")
        .forEach((el) => (next[el.dataset.slot!] = el));
      setSlots((prev) =>
        Object.keys(next).length === Object.keys(prev).length &&
        Object.keys(next).every((k) => prev[k] === next[k])
          ? prev
          : next,
      );
    };
    const decide = () => {
      const h = (el: Element | null) =>
        el ? (el as HTMLElement).offsetHeight : 0;
      const fill = (k: string) => root.querySelector(`[data-fill="${k}"]`);
      const wide = window.matchMedia(wideQuery).matches;
      const baseL = h(root.querySelector('[data-balance-base="left"]'));
      const baseR = h(root.querySelector('[data-balance-base="right"]'));
      // Card rỗng (không có nội dung) không tính.
      const present = list.filter((k) => h(fill(k)) > 0);
      const hs = present.map((k) => h(fill(k)) + gap);
      setSides((prev) => {
        const next: Record<string, Side> = {};
        list.forEach((k) => (next[k] = "R"));
        if (wide) {
          let best = 0;
          let bestCost = Infinity;
          for (let mask = 0; mask < 1 << present.length; mask++) {
            let l = baseL;
            let r = baseR;
            let penalty = 0;
            hs.forEach((v, i) => {
              const side: Side = mask & (1 << i) ? "L" : "R";
              if (side === "L") {
                l += v;
                penalty += movePenalty;
              } else r += v;
              if ((prev[present[i]] ?? "R") !== side) penalty += switchPenalty;
            });
            const cost = Math.abs(l - r) + penalty;
            if (cost < bestCost - 0.5) {
              bestCost = cost;
              best = mask;
            }
          }
          present.forEach((k, i) => (next[k] = best & (1 << i) ? "L" : "R"));
        }
        return Object.keys(next).length === Object.keys(prev).length &&
          Object.keys(next).every((k) => prev[k] === next[k])
          ? prev
          : next;
      });
    };
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(decide);
    };
    const ro = new ResizeObserver(schedule);
    const watch = () => {
      ro.disconnect();
      root
        .querySelectorAll("[data-balance-base], [data-fill]")
        .forEach((el) => ro.observe(el));
    };
    findSlots();
    watch();
    decide();
    const mo = new MutationObserver(() => {
      findSlots();
      watch();
      schedule();
    });
    mo.observe(root, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [sig, wideQuery, gap, movePenalty, switchPenalty]);

  /** Ô chờ bên trái cho `key` nếu card đó nên sang trái, ngược lại null. */
  const target = (key: string): HTMLElement | null =>
    sides[key] === "L" ? (slots[key] ?? null) : null;
  return { box, target };
}

/**
 * Số dòng cho một card danh sách nằm trong `.pb-col`: thêm/bớt từng dòng để
 * đáy cột của card gần đáy cột bên kia (lấp khoảng trống bằng nội dung thật).
 * Màn hẹp (cột xếp chồng) dùng `base`.
 */
export function useFitCount(total: number, base = 5, min = 3) {
  const ref = useRef<HTMLElement>(null);
  const [n, setN] = useState(base);
  useLayoutEffect(() => {
    const el = ref.current;
    const layout = el?.closest<HTMLElement>(".pb-layout");
    if (!el || !layout) return;
    let frame = 0;
    const step = () => {
      const col = el.closest<HTMLElement>(".pb-col");
      const other = col
        ? [...layout.querySelectorAll<HTMLElement>(":scope > .pb-col")].find(
            (c) => c !== col,
          )
        : undefined;
      if (!col || !other || getComputedStyle(col).display === "contents") {
        setN(base);
        return;
      }
      const row = el.querySelector("li")?.getBoundingClientRect().height ?? 60;
      const delta =
        other.getBoundingClientRect().bottom -
        col.getBoundingClientRect().bottom;
      setN((cur) => {
        const c = Math.min(Math.max(cur, min), Math.max(min, total));
        if (delta > row * 0.6 && c < total) return c + 1;
        if (delta < -row * 0.6 && c > min) return c - 1;
        return c;
      });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(step);
    };
    const ro = new ResizeObserver(schedule);
    layout.querySelectorAll(":scope > .pb-col").forEach((c) => ro.observe(c));
    const mo = new MutationObserver(schedule);
    mo.observe(layout, { childList: true, subtree: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
    };
  }, [total, base, min]);
  return [ref, Math.min(n, total)] as const;
}
