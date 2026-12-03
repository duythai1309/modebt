"use client";
import Link from "next/link";
import { buildCalendar, calendarToday } from "@/lib/core/calendar";
import { contactReason } from "@/lib/client/display";
import { useCallback } from "react";
import { api } from "@/lib/client/api";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { formatVnd } from "@/lib/core/format";
import { WelcomeScreen } from "@/components/sme/WelcomeScreen";
import { AgingCard, ReconcileCard } from "@/components/sme/DashboardCards";
import { DueCalendar } from "@/components/sme/DueCalendar";
import { DueLists } from "@/components/sme/DueLists";
import { Incoming } from "@/components/sme/Round3";
export default function Page() {
  const { data, error, refresh } = useLedgerLoad(
    useCallback(async () => {
      const [shop, reports, customers, suppliers] = await Promise.all([
        api.getShop(),
        api.getReports(),
        api.listCustomers(),
        api.listCustomers({ role: "supplier" }),
      ]);
      const details = await Promise.all(
        customers
          .filter((c) => c.balance > 0)
          .map((c) => api.getCustomer(c.id)),
      );
      return {
        promises: details.flatMap((d) => d.promises),
        shop,
        reports,
        customers,
        suppliers,
        date: new Date().toLocaleDateString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
        }),
      };
    }, []),
  );
  if (error)
    return (
      <div className="page-content">
        <p className="error" role="alert">
          {error}
        </p>
        <button onClick={() => void refresh()}>Thử lại</button>
      </div>
    );
  if (!data)
    return (
      <div className="page-content">
        <p className="skeleton">Đang mở sổ…</p>
      </div>
    );
  if (!data.customers.length && !data.suppliers.length)
    return <WelcomeScreen />;
  const r = data.reports;
  const example =
    data.customers.find((c) => c.name === "Quán cơm Bình Dân") ??
    data.customers.find((c) => c.balance > 0);
  const today = calendarToday();
  const { totals } = buildCalendar({
    customers: data.customers, promises: data.promises,
    payableSchedule: r.payableSchedule, today, from: today, to: today,
  });
  const difference = r.collectWithin7Days - r.dueWithin7Days;
  return (
    <div className="page-content calendar-dashboard">
      <header className="page-intro">
        <span>
          {data.shop.name} · Sổ ngày {data.date}
        </span>
        <h1>Tổng quan cửa hàng</h1>
      </header>
      <div className="r6-metrics">
        {[
          [
            "Chưa thu",
            r.totalOutstanding,
            r.overdueCollect,
            "total-receivable",
            "collect",
          ],
          ["Cần trả", r.totalPayable, r.overduePay, "total-payable", "pay"],
          [
            "Hôm nay cần thu",
            totals.collect,
            0,
            "collect-today",
            "",
          ],
          ["Hôm nay cần trả", totals.pay, 0, "pay-today", "pay"],
        ].map(([label, amount, overdue, testId, kind]) => (
          <section className={"card r6-metric " + kind} key={String(testId)}>
            <span>{label}</span>
            <strong className="big" data-testid={String(testId)}>
              {formatVnd(Number(amount))}
            </strong>
            {Number(overdue) > 0 && (
              <p className="debt">Quá hạn · {formatVnd(Number(overdue))}</p>
            )}
          </section>
        ))}
      </div>
      <div className="calendar-workspace">
        <DueCalendar customers={data.customers} />
        <aside className="calendar-insights" aria-label="Báo cáo cửa hàng">
          <section className="card week-balance">
            <span>7 ngày kể từ hôm nay</span>
            <h2>Cân đối thu trả</h2>
            {([["Theo hẹn thu", r.collectWithin7Days], ["Theo hạn trả", r.dueWithin7Days]] as const).map(([label, value]) => (
              <div key={label}>
                <div className="row"><span>{label}</span><strong>{formatVnd(value)}</strong></div>
                <div className="balance-bar" aria-hidden="true"><i style={{ width: (value / Math.max(r.collectWithin7Days, r.dueWithin7Days, 1)) * 100 + "%" }} /></div>
              </div>
            ))}
            <p>{difference === 0 ? "Số hẹn thu bằng số cần trả." : <>Số {difference > 0 ? "hẹn thu cao hơn số cần trả" : "cần trả cao hơn số hẹn thu"} <strong>{formatVnd(Math.abs(difference))}</strong>.</>}</p>
            <Link href="/cashflow">Xem dòng tiền →</Link>
          </section>
          <section className="card">
            <h2>Ưu tiên nhắc thu</h2>
            {r.collectFirst.slice(0, 3).map(party => (
              <Link className="priority-link" key={party.id} href={`/customers/${party.id}/remind`}>
                <span><b>{party.name}</b><small>{contactReason(party)}</small></span>
                <strong>{formatVnd(party.balance)}</strong>
              </Link>
            ))}
            {!r.collectFirst.length && <p>Chưa có khách cần nhắc thu.</p>}
          </section>
        </aside>
      </div>
      <DueLists
        customers={data.customers}
        suppliers={data.suppliers}
        promises={data.promises}
      />
      <Incoming />
      <div className="two-columns">
        <AgingCard aging={r.aging} />
        <ReconcileCard customer={example} />
      </div>
    </div>
  );
}
