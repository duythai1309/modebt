"use client";
import { useCallback } from "react";
import Link from "next/link";
import { ChartNoAxesCombined } from "lucide-react";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { formatVnd } from "@/lib/core/format";
import { AgingBars } from "@/components/reports/AgingBars";
import { RiskBadge } from "@/components/ui/RiskBadge";
export default function Page() {
  const { data, error } = useLoad(useCallback(() => api.getReports(), []));
  return (
    <>
      <p className="eyebrow">NHÌN LẠI CUỐN SỔ</p>
      <div className="page-heading">
        <ChartNoAxesCombined size={28} aria-hidden="true" />
        <h1>Báo cáo công nợ</h1>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <div className="skeleton">Đang tổng hợp sổ…</div>}
      {data && (
        <>
          <section className="card total">
            <p>Tổng nợ ngoài</p>
            <div className="big debt">{formatVnd(data.totalOutstanding)}</div>
          </section>
          <AgingBars aging={data.aging} />
          <section className="card">
            <h2>Nên thu trước</h2>
            {!data.collectFirst.length && <p>Tiệm chưa có khoản cần thu.</p>}
            {data.collectFirst.map((c) => (
              <Link
                className="customer-row"
                key={c.id}
                href={`/customers/${c.id}`}
              >
                <div>
                  <h3>{c.name}</h3>
                  <RiskBadge risk={c.risk} />
                  <p className="muted">{c.risk.explanation}</p>
                  <strong className="debt">{formatVnd(c.balance)} →</strong>
                </div>
              </Link>
            ))}
          </section>
        </>
      )}
    </>
  );
}
