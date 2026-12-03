"use client";
import { useLayoutEffect, useRef, useState } from "react";

export type Side = "L" | "R";

type Layout = { sides: Record<string, Side>; counts: Record<string, number> };
type Metric = {
  /** Chiều cao từng dòng đang hiện (đo thật); dòng chưa hiện ước bằng trung bình. */
  rows: number[];
  /** Phần cố định của card (tiêu đề, lọc…), không gồm nút "xem tất cả". */
  header: number;
  /** Chiều cao nút "xem tất cả" (hiện khi chưa đủ dòng). */
  more: number;
  total: number;
  min: number;
  /** Được ẩn hẳn card (0 dòng) không. */
  hide: boolean;
};
const cardHeight = (m: Metric, n: number) => {
  const avg = m.rows.reduce((s, v) => s + v, 0) / Math.max(1, m.rows.length);
  let h = m.header + (n < m.total ? m.more : 0);
  for (let i = 0; i < n; i++) h += m.rows[i] ?? avg;
  return h;
};

const same = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.keys(a).every((k) => a[k] === b[k]);

/**
 * Hai cột (trái: bảng danh sách, phải: chi tiết). Các card "filler" có ích
 * (`data-fill="<key>"`) được đặt vào cột sao cho hai đáy cột lệch ít nhất:
 * bên trái thì render qua portal vào ô chờ `data-slot="<key>"`, bên phải thì để
 * nguyên chỗ. Không kéo giãn card nào.
 *
 * Card danh sách co giãn được đánh dấu `data-fill-total` (+ `data-fill-min`)
 * trên phần tử card: hook chọn luôn số dòng (0 = ẩn, hoặc min…total) trong cùng
 * phép tính với việc chọn cột, nên không có vòng phản hồi và không bao giờ
 * dài quá đáy cột bên kia một cách vô ích.
 *
 * Gốc đo: `[data-balance-base="left"]` và `[data-balance-base="right"]` trong `box`.
 */
export function useSlotBalance({
  keys,
  wideQuery = "(min-width: 1101px)",
  gap = 16,
  movePenalty = 4,
  switchPenalty = 20,
  hidePenalty = 24,
}: {
  keys: string[];
  wideQuery?: string;
  gap?: number;
  /** Ưu tiên để card ở cột phải khi hai cách chia gần bằng nhau. */
  movePenalty?: number;
  /** Chống lật qua lại khi hai cách chia gần bằng nhau. */
  switchPenalty?: number;
  /** Ưu tiên hiện card co giãn hơn là ẩn hẳn. */
  hidePenalty?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout>({ sides: {}, counts: {} });
  const [slots, setSlots] = useState<Record<string, HTMLElement>>({});
  const metrics = useRef<Record<string, Metric>>({});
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
      setSlots((prev) => (same(prev, next) ? prev : next));
    };
    const decide = () => {
      // Đo nội dung tự nhiên trước khi CSS chia phần cao còn lại giữa hai cột.
      // Nếu đo cả phần kéo giãn, mỗi lần cân sẽ tưởng có thêm chỗ cho nhiều dòng.
      root.setAttribute("data-balance-measuring", "");
      const h = (el: Element | null | undefined) =>
        el ? (el as HTMLElement).offsetHeight : 0;
      const wide = window.matchMedia(wideQuery).matches;
      const baseHeight = (side: string) => {
        const cards = [...root.querySelectorAll(`[data-balance-base="${side}"]`)];
        return (
          cards.reduce((sum, card) => sum + h(card), 0) +
          Math.max(0, cards.length - 1) * gap
        );
      };
      const baseL = baseHeight("left");
      const baseR = baseHeight("right");
      const fixed: { k: string; h: number }[] = [];
      const vars: ({ k: string } & Metric)[] = [];
      for (const k of list) {
        const wrap = root.querySelector(`[data-fill="${k}"]`);
        const card = wrap?.querySelector<HTMLElement>("[data-fill-total]");
        if (card) {
          const total = Number(card.dataset.fillTotal) || 0;
          const min = Number(card.dataset.fillMin) || 1;
          const hide = card.dataset.fillHide !== "no";
          const rows = [
            ...card.querySelectorAll<HTMLElement>("[data-fill-row]"),
          ].map(h);
          const moreEl = card.querySelector("[data-fill-more]");
          const old = metrics.current[k];
          if (rows.length && card.offsetHeight) {
            const sum = rows.reduce((s, v) => s + v, 0);
            const moreH = moreEl ? h(moreEl) : 0;
            metrics.current[k] = {
              // giữ số đo các dòng đang ẩn từ lần trước
              rows: [...rows, ...(old?.rows.slice(rows.length) ?? [])],
              header: card.offsetHeight - sum - moreH,
              // Card có nút "xem tất cả" khi cắt bớt (data-fill-pager); chưa đo thì ước 52px.
              more:
                card.dataset.fillPager === undefined
                  ? 0
                  : moreEl
                    ? moreH
                    : old?.more || 52,
              total,
              min,
              hide,
            };
          } else if (old) metrics.current[k] = { ...old, total, min, hide };
          const m = metrics.current[k];
          if (m && total > 0) vars.push({ k, ...m });
        } else if (h(wrap) > 0) fixed.push({ k, h: h(wrap) + gap });
      }
      root.removeAttribute("data-balance-measuring");
      setLayout((prev) => {
        const sides: Record<string, Side> = {};
        const counts: Record<string, number> = {};
        // Card chưa đo được (đang tải, cao 0) giữ cột cũ — không coi là "về phải",
        // tránh lật qua lại khi card vừa đổi cột rồi tải lại.
        list.forEach((k) => (sides[k] = wide ? (prev.sides[k] ?? "R") : "R"));
        if (!wide)
          return same(prev.sides, sides) && same(prev.counts, counts)
            ? prev
            : { sides, counts };
        const was = (k: string) => prev.sides[k] ?? "R";
        const items = [...fixed.map((f) => f.k), ...vars.map((v) => v.k)];
        let best = {
          cost: Infinity,
          mask: 0,
          counts: {} as Record<string, number>,
        };
        for (let mask = 0; mask < 1 << items.length; mask++) {
          let l = baseL;
          let r = baseR;
          let penalty = 0;
          const side = (i: number): Side => (mask & (1 << i) ? "L" : "R");
          fixed.forEach((f, i) => {
            if (side(i) === "L") {
              l += f.h;
              penalty += movePenalty;
            } else r += f.h;
            if (was(f.k) !== side(i)) penalty += switchPenalty;
          });
          // Card co giãn: thử mọi số dòng (0 = ẩn) cho cách chia này.
          const tryVars = (
            j: number,
            l: number,
            r: number,
            p: number,
            cs: Record<string, number>,
          ) => {
            if (j === vars.length) {
              const cost = Math.abs(l - r) + p;
              if (cost < best.cost - 0.5)
                best = { cost, mask, counts: { ...cs } };
              return;
            }
            const v = vars[j];
            const s = side(fixed.length + j);
            if (v.hide)
              tryVars(j + 1, l, r, p + hidePenalty, { ...cs, [v.k]: 0 });
            for (let n = Math.min(v.min, v.total); n <= v.total; n++) {
              const add = cardHeight(v, n) + gap;
              const q =
                p +
                (s === "L" ? movePenalty : 0) +
                (was(v.k) !== s ? switchPenalty : 0);
              if (s === "L") tryVars(j + 1, l + add, r, q, { ...cs, [v.k]: n });
              else tryVars(j + 1, l, r + add, q, { ...cs, [v.k]: n });
            }
          };
          tryVars(0, l, r, penalty, {});
        }
        items.forEach((k, i) => (sides[k] = best.mask & (1 << i) ? "L" : "R"));
        // Card ẩn giữ nguyên cột cũ để không tính là "đổi cột" lần sau.
        vars.forEach((v) => {
          if (best.counts[v.k] === 0) sides[v.k] = was(v.k);
        });
        Object.assign(counts, best.counts);
        return same(prev.sides, sides) && same(prev.counts, counts)
          ? prev
          : { sides, counts };
      });
    };
    // Chốt an toàn: tối đa 3 lần quyết định bố cục mỗi giây; quá thì dồn về
    // một lần ở cuối cửa sổ — bố cục không thể nháy liên tục kể cả khi đo sai.
    let frame = 0;
    let timer = 0;
    const recent: number[] = [];
    const run = () => {
      const now = performance.now();
      while (recent.length && now - recent[0] > 1000) recent.shift();
      if (recent.length >= 3) {
        clearTimeout(timer);
        timer = window.setTimeout(run, 1000 - (now - recent[0]) + 16);
        return;
      }
      recent.push(now);
      decide();
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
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
    mo.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-fill-total"],
    });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [sig, wideQuery, gap, movePenalty, switchPenalty, hidePenalty]);

  /** Ô chờ bên trái cho `key` nếu card đó nên sang trái, ngược lại null. */
  const target = (key: string): HTMLElement | null =>
    layout.sides[key] === "L" && layout.counts[key] !== 0
      ? (slots[key] ?? null)
      : null;
  /** Số dòng cho card co giãn `key` (undefined = mặc định của card). */
  const count = (key: string): number | undefined => layout.counts[key];
  return { box, target, count };
}
