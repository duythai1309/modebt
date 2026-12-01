"use client";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { useId } from "react";
import "./ui.css";

/** Card with an icon header, optional subtitle/right slot and a divider — the v2 building block. */
export function Panel({
  icon: Icon,
  title,
  subtitle,
  right,
  children,
  className = "",
  flush = false,
  id,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  flush?: boolean;
  id?: string;
}) {
  const titleId = useId();
  return (
    <section
      className={"v2-panel " + className}
      aria-labelledby={titleId}
      id={id}
    >
      <header className="v2-panel-head">
        <div className="v2-panel-title">
          <span className="v2-icon" aria-hidden="true">
            <Icon size={18} />
          </span>
          <div>
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </div>
        {right && <div className="v2-panel-right">{right}</div>}
      </header>
      <div className={flush ? "v2-panel-body flush" : "v2-panel-body"}>
        {children}
      </div>
    </section>
  );
}

export type Tone = "up" | "down" | "warn" | "neutral";

export function Kpi({
  icon: Icon,
  label,
  value,
  unit,
  chip,
  tone = "neutral",
  viz,
  href,
  onClick,
  pressed,
  testId,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  unit?: string;
  chip?: string;
  tone?: Tone;
  viz?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  pressed?: boolean;
  testId?: string;
}) {
  const body = (
    <>
      <div className="v2-kpi-top">
        <span className="v2-icon sm" aria-hidden="true">
          <Icon size={16} />
        </span>
        {chip && <span className={"v2-chip " + tone}>{chip}</span>}
      </div>
      <div className="v2-kpi-value">
        <strong data-testid={testId}>{value}</strong>
        {unit && <span>{unit}</span>}
      </div>
      <div className="v2-kpi-foot">
        <span>{label}</span>
        {viz && <span className="v2-kpi-viz">{viz}</span>}
      </div>
    </>
  );
  if (onClick)
    return (
      <button
        type="button"
        className="v2-kpi v2-kpi-btn"
        aria-pressed={pressed}
        onClick={onClick}
      >
        {body}
      </button>
    );
  return href ? (
    <Link href={href} className="v2-kpi">
      {body}
    </Link>
  ) : (
    <div className="v2-kpi">{body}</div>
  );
}

/** Tiny area sparkline; `color` is a CSS colour. */
export function Sparkline({
  data,
  color = "var(--v2-accent)",
  label,
}: {
  data: number[];
  color?: string;
  label?: string;
}) {
  const id = useId().replace(/:/g, "");
  const W = 72;
  const H = 30;
  if (data.length < 2) return null;
  const max = Math.max(1, ...data);
  const pts = data.map(
    (v, i) =>
      [(i / (data.length - 1)) * W, H - 2 - (v / max) * (H - 4)] as const,
  );
  const line = pts
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join("");
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Mini stacked bar for a share split. */
export function SplitBar({
  parts,
}: {
  parts: { value: number; color: string }[];
}) {
  return (
    <span className="v2-split" aria-hidden="true">
      {parts.map((p, i) =>
        p.value > 0 ? (
          <i key={i} style={{ flexGrow: p.value, background: p.color }} />
        ) : null,
      )}
    </span>
  );
}

export type DonutSlice = {
  label: string;
  value: number;
  color: string;
  display?: string;
};

export function Donut({
  slices,
  centerValue,
  centerLabel,
  size = 148,
}: {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  size?: number;
}) {
  const total = Math.max(
    1,
    slices.reduce((s, x) => s + x.value, 0),
  );
  const r = 42;
  const c = 2 * Math.PI * r;
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 1.6 : 0;
  const starts = slices.map((_, i) =>
    slices.slice(0, i).reduce((t, x) => t + (x.value / total) * c, 0),
  );
  return (
    <div className="v2-donut">
      <div className="v2-donut-ring" style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label={`${centerLabel}: ${centerValue}`}
        >
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="#eef0f3"
            strokeWidth="13"
          />
          {slices.map((s, i) => {
            const offset = starts[i];
            const len = (s.value / total) * c;
            const el = (
              <circle
                key={s.label}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="13"
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 50 50)"
              />
            );
            return s.value > 0 ? el : null;
          })}
        </svg>
        <span className="v2-donut-center">
          <b>{centerValue}</b>
          <small>{centerLabel}</small>
        </span>
      </div>
      <ul className="v2-legend">
        {slices.map((s) => (
          <li key={s.label}>
            <span>
              <i style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </span>
            <b>{s.display ?? Math.round((s.value / total) * 100) + "%"}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type RankRow = {
  id: string;
  label: string;
  value: number;
  display: string;
  note?: string;
  href?: string;
  tone?: "accent" | "danger" | "pay";
};

/** Horizontal ranking bars with a track and value label, like the reference's “top” panels. */
export function RankBars({ rows }: { rows: RankRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="v2-rank">
      {rows.map((r) => {
        const inner = (
          <>
            <span className="v2-rank-label">
              {r.label}
              {r.note && <small>{r.note}</small>}
            </span>
            <span className="v2-rank-track" aria-hidden="true">
              <i
                className={r.tone ?? "accent"}
                style={{ width: (r.value / max) * 100 + "%" }}
              />
            </span>
            <b>{r.display}</b>
          </>
        );
        return (
          <li key={r.id}>
            {r.href ? <Link href={r.href}>{inner}</Link> : <div>{inner}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export function PageHead({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="v2-head">
      <div>
        <p className="v2-eyebrow">
          <span className="v2-live" aria-hidden="true" />
          {eyebrow}
        </p>
        <h1>{title}</h1>
        {subtitle && <div className="v2-sub">{subtitle}</div>}
      </div>
      {actions && <div className="v2-head-actions">{actions}</div>}
    </header>
  );
}
