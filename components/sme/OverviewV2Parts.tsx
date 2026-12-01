"use client";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  HandCoins,
  PieChart,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import type {
  CalendarResponse,
  CustomerSummary,
  Reports,
  Weekly,
} from "@/lib/contracts";
import { shiftDay } from "@/lib/core/calendar";
import { formatDay, formatVnd } from "@/lib/core/format";
import { dueDays, dueLabel } from "@/lib/client/display";
import { weekColumns } from "./OverviewInsights";
import { Donut, Kpi, Panel, RankBars, Sparkline, SplitBar } from "./ui/Panel";

const IN = "#15803d";
const OUT = "#c2410c";
const AGING = ["#f0a3c9", "#d82d8b", "#7a0049"];
const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000)
    return (a / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + "tr";
  if (a >= 1_000) return Math.round(a / 1e3) + "k";
  return String(a);
};

type KpiData = {
  reports: Reports;
  customers: CustomerSummary[];
  suppliers: CustomerSummary[];
  upcoming: CalendarResponse;
  weekly: Weekly | null;
  today: string;
};

function daily(
  cal: CalendarResponse,
  today: string,
  kind: "collect" | "pay",
  n = 14,
) {
  return Array.from({ length: n }, (_, i) => {
    const d = shiftDay(today, i);
    return cal.events
      .filter((e) => e.date === d && e.kind === kind)
      .reduce((s, e) => s + e.amount, 0);
  });
}

export function KpiRowV2({
  data,
  onOverdue,
}: {
  data: KpiData;
  onOverdue: () => void;
}) {
  const r = data.reports;
  const od = data.upcoming.overdue;
  const odIn = od
    .filter((e) => e.kind === "collect")
    .reduce((s, e) => s + e.amount, 0);
  const odOut = od
    .filter((e) => e.kind === "pay")
    .reduce((s, e) => s + e.amount, 0);
  const weeks = weekColumns(data.upcoming, data.today).slice(1);
  const w = data.weekly;
  const ratio =
    w && w.newCredit > 0 ? Math.round((w.collected / w.newCredit) * 100) : null;
  const promises7 = data.upcoming.events.filter(
    (e) => e.kind === "collect" && e.date <= shiftDay(data.today, 6),
  ).length;
  const dues7 = data.upcoming.events.filter(
    (e) => e.kind === "pay" && e.date <= shiftDay(data.today, 6),
  ).length;
  return (
    <div className="v2-kpis">
      <Kpi
        icon={Wallet}
        label="Chưa thu"
        value={formatVnd(r.totalOutstanding)}
        chip={`${data.customers.filter((c) => c.balance > 0).length} khách`}
        href="/customers"
        testId="total-receivable"
        viz={
          <SplitBar
            parts={[
              { value: r.aging.d0_7, color: AGING[0] },
              { value: r.aging.d8_30, color: AGING[1] },
              { value: r.aging.d31plus, color: AGING[2] },
            ]}
          />
        }
      />
      <Kpi
        icon={Truck}
        label="Cần trả NCC"
        value={formatVnd(r.totalPayable)}
        chip={`${data.suppliers.filter((c) => c.balance > 0).length} NCC`}
        href="/suppliers"
        testId="total-payable"
        viz={
          <Sparkline
            data={weeks.map((c) => c.outflow)}
            color={OUT}
            label="Phải trả 8 tuần tới"
          />
        }
      />
      <button type="button" className="v2-kpi v2-kpi-btn" onClick={onOverdue}>
        <div className="v2-kpi-top">
          <span className="v2-icon sm danger" aria-hidden="true">
            <AlertTriangle size={16} />
          </span>
          {od.length > 0 && <span className="v2-chip warn">Cần xử lý</span>}
        </div>
        <div className="v2-kpi-value">
          <strong>{od.length}</strong>
          <span>khoản</span>
        </div>
        <div className="v2-kpi-foot">
          <span>
            Quá hạn · thu {compact(odIn)} · trả {compact(odOut)}
          </span>
          <span className="v2-kpi-viz">
            <SplitBar
              parts={[
                { value: odIn, color: IN },
                { value: odOut, color: OUT },
              ]}
            />
          </span>
        </div>
      </button>
      <Kpi
        icon={ArrowDownLeft}
        label="Khách hẹn trả 7 ngày"
        value={formatVnd(r.collectWithin7Days)}
        chip={`${promises7} lời hẹn`}
        tone="up"
        testId="collect-week"
        viz={
          <Sparkline
            data={daily(data.upcoming, data.today, "collect")}
            color={IN}
            label="Thu theo hẹn 14 ngày"
          />
        }
      />
      <Kpi
        icon={ArrowUpRight}
        label="Phải trả 7 ngày"
        value={formatVnd(r.dueWithin7Days)}
        chip={`${dues7} kỳ`}
        testId="pay-week"
        viz={
          <Sparkline
            data={daily(data.upcoming, data.today, "pay")}
            color={OUT}
            label="Phải trả 14 ngày"
          />
        }
      />
      <Kpi
        icon={HandCoins}
        label={w ? "Đã thu tuần này" : "Tuần này"}
        value={w ? formatVnd(w.collected) : "—"}
        chip={
          ratio === null
            ? undefined
            : `${ratio >= 100 ? "▲" : "▼"} ${ratio}% bán chịu`
        }
        tone={ratio === null ? "neutral" : ratio >= 100 ? "up" : "down"}
        viz={
          w ? (
            <SplitBar
              parts={[
                { value: w.collected, color: IN },
                { value: w.newCredit, color: "#cbd5e1" },
              ]}
            />
          ) : undefined
        }
      />
    </div>
  );
}

export function AgingDonutPanel({ reports }: { reports: Reports }) {
  const a = reports.aging;
  return (
    <Panel
      icon={PieChart}
      title="Tiền chưa thu nằm bao lâu"
      subtitle="Tính từ lần mua chịu cũ nhất"
    >
      <Donut
        slices={[
          { label: "0–7 ngày", value: a.d0_7, color: AGING[0] },
          { label: "8–30 ngày", value: a.d8_30, color: AGING[1] },
          { label: "Trên 30 ngày", value: a.d31plus, color: AGING[2] },
        ]}
        centerValue={compact(reports.totalOutstanding)}
        centerLabel="chưa thu"
        size={132}
      />
      <p className="v2-note">
        {Math.round((a.d31plus / Math.max(1, reports.totalOutstanding)) * 100)}%
        đã nằm ở khách trên 30 ngày.{" "}
        <Link href="/reports#phai-thu">Xem phải thu →</Link>
      </p>
    </Panel>
  );
}

export function TopHoldersPanel({
  customers,
  reports,
}: {
  customers: CustomerSummary[];
  reports: Reports;
}) {
  const total = Math.max(1, reports.totalOutstanding);
  const top = customers
    .filter((c) => c.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 6);
  const share = Math.round(
    (top.reduce((s, c) => s + c.balance, 0) / total) * 100,
  );
  return (
    <Panel
      icon={Users}
      title="Khách giữ nhiều tiền nhất"
      subtitle={`6 khách đầu chiếm ${share}% tổng chưa thu · đỏ: rủi ro cao`}
      right={
        <Link className="v2-link" href="/customers">
          Tất cả khách
        </Link>
      }
    >
      <RankBars
        rows={top.map((c) => ({
          id: c.id,
          label: c.name,
          note: `${Math.round((c.balance / total) * 100)}% tổng chưa thu`,
          value: c.balance,
          display: formatVnd(c.balance),
          href: `/customers/${c.id}`,
          tone: c.risk.level === "high" ? "danger" : "accent",
        }))}
      />
    </Panel>
  );
}

export function SupplierSoonPanel({
  suppliers,
  today,
}: {
  suppliers: CustomerSummary[];
  today: string;
}) {
  const rows = suppliers
    .filter((s) => s.nextDue && s.balance > 0)
    .sort((a, b) => a.nextDue!.dueDate.localeCompare(b.nextDue!.dueDate))
    .slice(0, 6);
  return (
    <Panel
      icon={Truck}
      title="Nhà cung cấp cần trả sớm"
      subtitle={`Kỳ trả gần nhất của từng nhà cung cấp · hôm nay ${formatDay(today)}`}
      right={
        <Link className="v2-link" href="/suppliers">
          Tất cả NCC
        </Link>
      }
      flush
    >
      <div className="v2-scroll">
        <table className="v2-table">
          <thead>
            <tr>
              <th>Nhà cung cấp</th>
              <th>Hạn</th>
              <th className="num">Kỳ này</th>
              <th className="num">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const d = dueDays(s.nextDue!.dueDate);
              return (
                <tr key={s.id}>
                  <td>
                    <Link href={`/suppliers/${s.id}`}>{s.name}</Link>
                  </td>
                  <td>{formatDay(s.nextDue!.dueDate)}</td>
                  <td className="num">
                    <b>{formatVnd(s.nextDue!.amount)}</b>
                  </td>
                  <td className="num">
                    <span
                      className={
                        "v2-badge " + (d < 0 ? "danger" : d <= 3 ? "warn" : "")
                      }
                    >
                      {dueLabel(s.nextDue!.dueDate)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
