"use client";
import { useCallback } from "react";
import { api } from "@/lib/client/api";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { formatVnd } from "@/lib/core/format";
import { WelcomeScreen } from "@/components/sme/WelcomeScreen";
import {
  AgingCard,
  ContactsCard,
  ReconcileCard,
  ScheduleCard,
} from "@/components/sme/DashboardCards";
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
      return {
        shop,
        reports,
        customers,
        suppliers,
        date: new Date().toLocaleDateString("vi-VN"),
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
      <div className="two-columns">
        <section className="card metric metric-receivable">
          <span>Khách còn phải thanh toán</span>
          <strong className="big" data-testid="total-receivable">
            {formatVnd(r.totalOutstanding)}
          </strong>
          <span>
            {data.customers.filter((c) => c.balance > 0).length} khách còn số dư
          </span>
        </section>
        <section className="card metric metric-payable">
          <span>Cửa hàng còn phải trả</span>
          <strong className="big" data-testid="total-payable">
            {formatVnd(r.totalPayable)}
          </strong>
          <span>
            {data.suppliers.filter((c) => c.balance > 0).length} nhà cung cấp
          </span>
        </section>
      </div>
      <Incoming />
      <div className="two-columns">
        <ContactsCard customers={r.collectFirst} />
        <ScheduleCard
          schedule={r.payableSchedule}
          dueWithin7Days={r.dueWithin7Days}
        />
      </div>
      <div className="two-columns">
        <AgingCard aging={r.aging} />
        <ReconcileCard customer={example} />
      </div>
    </div>
  );
}
