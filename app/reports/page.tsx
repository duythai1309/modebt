"use client";
import { useCallback } from "react";
import { api } from "@/lib/client/api";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { formatVnd } from "@/lib/core/format";
import {
  AgingCard,
  ContactsCard,
  ScheduleCard,
  ReconcileCard,
} from "@/components/sme/DashboardCards";
export default function Page() {
  const { data, error } = useLedgerLoad(
    useCallback(async () => {
      const [shop, reports, customers] = await Promise.all([
        api.getShop(),
        api.getReports(),
        api.listCustomers(),
      ]);
      return {
        shop,
        reports,
        customers,
        date: new Date().toLocaleDateString("vi-VN"),
      };
    }, []),
  );
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (!data)
    return (
      <div className="page-content">
        <p className="skeleton">Đang tổng hợp thu và trả…</p>
      </div>
    );
  const r = data.reports;
  return (
    <div className="page-content">
      <header className="page-intro">
        <span>
          {data.shop.name} · Sổ ngày {data.date}
        </span>
        <h1>Báo cáo thu và trả</h1>
        <p>
          Kiểm tra thời gian khoản phải thu, hạn phải trả và giao dịch tạo nên
          số dư.
        </p>
      </header>
      <div className="two-columns">
        <section className="card metric metric-receivable">
          <span>Phải thu trên 30 ngày</span>
          <strong className="big">{formatVnd(r.aging.d31plus)}</strong>
          <span>
            {r.totalOutstanding
              ? Math.round((r.aging.d31plus / r.totalOutstanding) * 100)
              : 0}
            % trong tổng {formatVnd(r.totalOutstanding)} chưa thu
          </span>
        </section>
        <section className="card metric metric-payable">
          <span>Đến hạn trả trong 7 ngày</span>
          <strong className="big">{formatVnd(r.dueWithin7Days)}</strong>
          <span>Trong tổng {formatVnd(r.totalPayable)} phải trả</span>
        </section>
      </div>
      <div className="two-columns">
        <AgingCard aging={r.aging} />
        <ScheduleCard
          schedule={r.payableSchedule}
          dueWithin7Days={r.dueWithin7Days}
          chart
        />
      </div>
      <div className="two-columns">
        <ContactsCard customers={r.collectFirst} />
        <ReconcileCard
          customer={
            data.customers.find((c) => c.name === "Quán cơm Bình Dân") ??
            data.customers[0]
          }
        />
      </div>
    </div>
  );
}
