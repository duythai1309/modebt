"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Aging, CustomerSummary, PayableDue } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { usePayableAlerts } from "@/lib/client/payable-reminders";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { formatDay, formatVnd } from "@/lib/core/format";
import { contactReason, shortName } from "@/lib/client/display";
export function AgingCard({ aging: a }: { aging: Aging }) {
  const total = a.d0_7 + a.d8_30 + a.d31plus;
  return (
    <section className="card">
      <h2>Tiền còn chờ thu bao lâu?</h2>
      <p className="muted">
        Tính từ ngày ghi bán chịu. Khoản thanh toán trừ vào lần mua cũ nhất
        trước.
      </p>
      <div className="aging-track" role="img" aria-label="Thời gian chưa thu">
        {[a.d0_7, a.d8_30, a.d31plus].map((n, i) => (
          <span
            key={i}
            style={{ width: `${total ? (n / total) * 100 : 0}%` }}
          />
        ))}
      </div>
      {(
        [
          ["0–7 ngày", a.d0_7],
          ["8–30 ngày", a.d8_30],
          ["Trên 30 ngày", a.d31plus],
        ] as const
      ).map(([label, amount]) => (
        <div className="item-row" key={label}>
          <div>
            <strong>{label}</strong>
            <p>
              {total ? Math.round((amount / total) * 100) : 0}% tổng phải thu
            </p>
          </div>
          <strong>{formatVnd(amount)}</strong>
        </div>
      ))}
    </section>
  );
}
export function ContactsCard({ customers }: { customers: CustomerSummary[] }) {
  const ids = customers
    .slice(0, 3)
    .map((c) => c.id)
    .join(",");
  const details = useLedgerLoad(
    useCallback(
      () =>
        Promise.all(ids ? ids.split(",").map((id) => api.getCustomer(id)) : []),
      [ids],
    ),
  );
  return (
    <section className="card">
      <h2>Khách cần liên hệ</h2>
      {customers.length === 0 && (
        <p className="muted">Chưa có khoản cần liên hệ.</p>
      )}
      {customers.slice(0, 3).map((c) => {
        const due = details.data
          ?.find((d) => d.customer.id === c.id)
          ?.promises.find((p) => p.status === "open");
        return (
          <div className="item-row" key={c.id}>
            <div>
              <strong>{c.name}</strong>
              <p>
                {due
                  ? "Hẹn thanh toán " + formatDay(due.dueDate)
                  : contactReason(c)}
              </p>
            </div>
            <strong>{formatVnd(c.balance)}</strong>
          </div>
        );
      })}
      {customers[0] && (
        <Link href={`/customers/${customers[0].id}/remind`}>
          Soạn lời nhắc cho {shortName(customers[0].name)}
        </Link>
      )}
    </section>
  );
}
export function ScheduleCard({
  schedule,
  dueWithin7Days,
  chart = false,
}: {
  schedule: PayableDue[];
  dueWithin7Days: number;
  chart?: boolean;
}) {
  const alerts = usePayableAlerts(schedule);
  const max = Math.max(...schedule.map((d) => d.amount), 1);
  const shown = chart ? schedule : schedule.slice(0, 2);
  return (
    <section className="card">
      <h2>{chart ? "Tiền cần chuẩn bị theo hạn trả" : "Lịch trả tiền hàng"}</h2>
      {alerts.map((d) => (
        <p
          className="warning"
          role="status"
          key={`${d.supplierId}-${d.dueDate}`}
        >
          Nhắc chuẩn bị {formatVnd(d.amount)} cho {shortName(d.supplierName)}{" "}
          trước {formatDay(d.dueDate)}.
        </p>
      ))}
      <p className="muted">
        Trong 7 ngày tới cần chuẩn bị {formatVnd(dueWithin7Days)} cho các kỳ
        trả.
      </p>
      {shown.map((d, i) => (
        <div key={`${d.supplierId}-${d.dueDate}-${i}`}>
          <div className="item-row">
            <div>
              <strong>
                {formatDay(d.dueDate)} · {shortName(d.supplierName)}
              </strong>
              {!chart && <p>Tiền hàng đến hạn</p>}
            </div>
            <strong>{formatVnd(d.amount)}</strong>
          </div>
          {chart && (
            <div className="schedule-bar">
              <span style={{ width: `${(d.amount / max) * 100}%` }} />
            </div>
          )}
        </div>
      ))}
      {!shown.length && <p className="muted">Chưa có kỳ trả nào.</p>}
      <Link href="/suppliers">Đối chiếu từng lô hàng</Link>
    </section>
  );
}
export function ReconcileCard({ customer }: { customer?: CustomerSummary }) {
  const data = useLedgerLoad(
    useCallback(
      () => (customer ? api.getCustomer(customer.id) : Promise.resolve(null)),
      [customer],
    ),
  );
  const router = useRouter();
  const [error, setError] = useState("");
  const valid = data.data?.entries.filter((e) => !e.voidedAt) ?? [];
  const bought = valid
    .filter((e) => e.kind === "credit")
    .reduce((s, e) => s + e.amount, 0);
  const paid = valid
    .filter((e) => e.kind === "payment")
    .reduce((s, e) => s + e.amount, 0);
  return (
    <section className="card">
      <h2>Đối chiếu một khoản thực tế trong sổ</h2>
      {customer ? (
        <>
          <p className="muted">{customer.name}</p>
          <div className="item-row">
            <div>
              <strong>Bán chịu</strong>
              <p>Giá trị đã ghi vào sổ</p>
            </div>
            <strong>{formatVnd(bought)}</strong>
          </div>
          <div className="item-row">
            <div>
              <strong>Đã nhận</strong>
              <p>Trừ khỏi số phải thu</p>
            </div>
            <strong>−{formatVnd(paid)}</strong>
          </div>
          <div className="item-row">
            <div>
              <strong>Còn phải thu</strong>
              <p>Số tiền khách thấy khi mở sổ</p>
            </div>
            <strong>{formatVnd(customer.balance)}</strong>
          </div>
          <button
            className="text-button text-link"
            onClick={async () => {
              try {
                const link = await api.getShareLink(customer.id);
                router.push(`/s/${link.token}`);
              } catch {
                setError("Chưa mở được bản đối chiếu. Bạn thử lại nhé.");
              }
            }}
          >
            Mở bản đối chiếu của khách
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <p className="muted">Thêm khách và khoản đầu tiên để đối chiếu.</p>
      )}
    </section>
  );
}
