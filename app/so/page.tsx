"use client";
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
  return (
    <div className="page-content">
      <header className="page-intro">
        <span>
          {data.shop.name} · Sổ ngày {data.date}
        </span>
        <h1>Sổ cuối ngày</h1>
        <p>Rà lời hẹn của khách và dành tiền cho kỳ nhập hàng sắp tới.</p>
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
            "Khách hẹn trả 7 ngày tới",
            r.collectWithin7Days,
            0,
            "collect-week",
            "",
          ],
          ["Đến hạn trả 7 ngày tới", r.dueWithin7Days, 0, "pay-week", ""],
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
      <DueLists
        customers={data.customers}
        suppliers={data.suppliers}
        promises={data.promises}
      />
      <DueCalendar customers={data.customers} />
      <Incoming />
      <div className="two-columns">
        <AgingCard aging={r.aging} />
        <ReconcileCard customer={example} />
      </div>
    </div>
  );
}
