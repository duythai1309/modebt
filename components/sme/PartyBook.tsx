"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import type { Entry, PartyRole } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { setPayableReminder } from "@/lib/client/payable-reminders";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { formatDay, formatVnd } from "@/lib/core/format";
import {
  dueDays,
  dueLabel,
  initials,
  increase,
  labels,
  partyPath,
} from "@/lib/client/display";
import { LastReminderNote } from "@/components/customer/LastReminderNote";
import { PromiseSheet } from "@/components/customer/PromiseSheet";
import { ShareLinkButton } from "@/components/customer/ShareLinkButton";
import { VoidSheet } from "@/components/customer/VoidSheet";
import { AddCustomerSheet } from "@/components/home/AddCustomerSheet";

export function PartyBook({
  role,
  initialId,
}: {
  role: PartyRole;
  initialId?: string;
}) {
  const actions = useLedgerActions();
  const supplier = role === "supplier";
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [add, setAdd] = useState(false);
  const data = useLedgerLoad(
    useCallback(
      () => api.listCustomers({ role, q, sort: supplier ? "due" : "balance" }),
      [role, q, supplier],
    ),
  );
  const report = useLedgerLoad(
    useCallback(
      () => (supplier ? api.getReports() : Promise.resolve(null)),
      [supplier],
    ),
  );
  const selected =
    initialId ??
    (supplier
      ? data.data?.[0]?.id
      : (data.data?.[1]?.id ?? data.data?.[0]?.id));
  const rows =
    data.data?.filter(
      (c) =>
        filter === "all" ||
        (filter === "balance" && c.balance > 0) ||
        (filter === "risk" && c.risk.level !== "low"),
    ) ?? [];
  return (
    <>
      <header className="page-header">
        <div>
          <h1>{supplier ? "Nhà cung cấp" : "Sổ theo khách hàng"}</h1>
          {supplier && (
            <p>
              Cần trả {formatVnd(report.data?.totalPayable ?? 0)} · Các kỳ đến
              hạn được xếp trước
            </p>
          )}
        </div>
        {actions.canWrite && (
          <button
            onClick={() =>
              supplier ? actions.openEntry("purchase") : setAdd(true)
            }
          >
            <Plus size={18} aria-hidden="true" />
            {supplier ? "Nhập hàng chịu" : "Khách mới"}
          </button>
        )}
      </header>
      <div className="book-layout">
        <section className="party-master">
          {!supplier && (
            <div className="master-controls">
              <div className="search-box">
                <Search size={18} aria-hidden="true" />
                <input
                  data-search-parties
                  aria-label="Tìm khách"
                  value={q}
                  placeholder="Tìm theo tên…"
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <div className="segmented">
                {[
                  ["all", "Tất cả"],
                  ["balance", "Chưa thu"],
                  ["risk", "Cần lưu ý"],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    aria-pressed={filter === v}
                    onClick={() => setFilter(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          )}
          {supplier && (
            <div className="master-controls">
              <div className="search-box">
                <Search size={18} aria-hidden="true" />
                <input
                  data-search-parties
                  aria-label="Tìm nhà cung cấp"
                  value={q}
                  placeholder="Tìm nhà cung cấp…"
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <button className="text-button" onClick={() => setAdd(true)}>
                + Nhà cung cấp mới
              </button>
            </div>
          )}
          {data.error && (
            <p className="error" role="alert">
              {data.error}
            </p>
          )}
          {!data.data && !data.error && (
            <p className="skeleton">Đang mở danh sách…</p>
          )}
          <div className="table-scroll">
            <table
              className="party-table"
              data-testid={supplier ? "supplier-table" : "customer-table"}
            >
              <thead>
                <tr>
                  <th className="party-col">
                    {supplier ? "Nhà cung cấp" : "Khách"}
                  </th>
                  <th className="amount-col">
                    {supplier ? "Cần trả" : "Chưa thu ↓"}
                  </th>
                  <th className="date-col">
                    {supplier ? "Hạn gần nhất" : "Từ ngày"}
                  </th>
                  <th className="status-col">
                    {supplier ? "Trạng thái" : "Mức lưu ý"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr
                    key={c.id}
                    className={selected === c.id ? "selected" : ""}
                    data-testid={`party-row-${c.id}`}
                  >
                    <td>
                      <Link
                        href={partyPath(role, c.id)}
                        aria-current={selected === c.id ? "page" : undefined}
                      >
                        <span
                          className={`avatar ${supplier ? "supplier" : ""}`}
                          aria-hidden="true"
                        >
                          {initials(c.name)}
                        </span>
                        <span>{c.name}</span>
                      </Link>
                    </td>
                    <td>
                      <strong className={c.balance === 0 ? "positive" : ""}>
                        {c.balance === 0
                          ? supplier
                            ? "Đã trả đủ"
                            : "Đã thanh toán đủ"
                          : formatVnd(c.balance)}
                      </strong>
                    </td>
                    <td>
                      {supplier
                        ? c.nextDue
                          ? formatDay(c.nextDue.dueDate)
                          : "–"
                        : c.oldestUnpaidAt
                          ? formatDay(c.oldestUnpaidAt)
                          : "–"}
                    </td>
                    <td>
                      {supplier ? (
                        c.nextDue ? (
                          <span
                            className={
                              dueDays(c.nextDue.dueDate) <= 7 ? "badge" : ""
                            }
                          >
                            {dueLabel(c.nextDue.dueDate)}
                          </span>
                        ) : (
                          "–"
                        )
                      ) : c.balance > 0 ? (
                        <span className={`badge ${c.risk.level}`}>
                          {c.risk.level === "high"
                            ? "Cao"
                            : c.risk.level === "medium"
                              ? "Vừa"
                              : "Thấp"}
                        </span>
                      ) : (
                        "–"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.data && !rows.length && (
            <div className="empty">
              <p>
                {q
                  ? "Chưa tìm thấy tên phù hợp."
                  : "Chưa có đối tác trong sổ này."}
              </p>
              <button onClick={() => setAdd(true)}>
                Thêm {supplier ? "nhà cung cấp" : "khách hàng"}
              </button>
            </div>
          )}
        </section>
        {selected ? (
          <PartyDetail
            key={selected}
            id={selected}
            role={role}
            scrollOnLoad={!!initialId}
          />
        ) : (
          <section className="card empty">
            <h2>Chọn một {supplier ? "nhà cung cấp" : "khách hàng"}</h2>
            <p className="muted">Thông tin đối chiếu sẽ hiện tại đây.</p>
          </section>
        )}
      </div>
      {add && (
        <AddCustomerSheet
          role={role}
          onClose={() => setAdd(false)}
          onSaved={() => {
            ledgerChanged();
          }}
        />
      )}
    </>
  );
}

function PartyDetail({
  id,
  role,
  scrollOnLoad,
}: {
  id: string;
  role: PartyRole;
  scrollOnLoad: boolean;
}) {
  const supplier = role === "supplier";
  const { openEntry, notify, canWrite } = useLedgerActions();
  const [voided, setVoided] = useState<Entry>();
  const [promise, setPromise] = useState(false);
  const [share, setShare] = useState(false);
  const [localReminder, setLocalReminder] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const scrolled = useRef(false);
  const load = useLedgerLoad(
    useCallback(async () => {
      const [detail, report] = await Promise.all([
        api.getCustomer(id),
        supplier ? api.getReports() : Promise.resolve(null),
      ]);
      return {
        ...detail,
        schedule:
          report?.payableSchedule.filter((d) => d.supplierId === id) ?? [],
      };
    }, [id, supplier]),
  );
  useEffect(() => {
    if (
      !scrolled.current &&
      scrollOnLoad &&
      load.data &&
      window.innerWidth <= 840
    ) {
      scrolled.current = true;
      ref.current?.scrollIntoView({ behavior: "instant", block: "start" });
    }
  }, [scrollOnLoad, load.data]);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(`modebt:payable-reminder:${id}`);
      if (stored) queueMicrotask(() => setLocalReminder(stored === "1"));
    } catch {}
  }, [id]);
  if (load.error)
    return (
      <p className="error" role="alert">
        {load.error}
      </p>
    );
  if (!load.data) return <p className="skeleton">Đang đối chiếu sổ…</p>;
  const { customer: c, entries, promises, schedule } = load.data;
  if (c.role !== role)
    return <p className="error">Đối tác không thuộc sổ này.</p>;
  return (
    <section className="party-detail" ref={ref} data-testid="party-detail">
      <div className={`party-hero ${supplier ? "supplier-hero" : ""}`}>
        <div className="row">
          <div className="identity">
            <span
              className={`avatar large ${supplier ? "supplier" : ""}`}
              aria-hidden="true"
            >
              {initials(c.name)}
            </span>
            <div>
              <h2>{c.name}</h2>
              <p>
                {supplier
                  ? "Nhập hàng chịu, theo dõi từng kỳ trả"
                  : `${entries.filter((e) => e.kind === "credit" && !e.voidedAt).length} lần mua chịu${c.oldestUnpaidAt ? ` · khoản cũ nhất ngày ${formatDay(c.oldestUnpaidAt)}` : ""}`}
              </p>
            </div>
          </div>
          <div className="amount">
            <span>{supplier ? "Cần trả" : "Chưa thu"}</span>
            <strong data-testid="party-balance">{formatVnd(c.balance)}</strong>
          </div>
        </div>
        {supplier ? (
          <div className="due-boxes">
            {schedule.map((d) => (
              <div
                className={`due-box ${dueDays(d.dueDate) <= 7 ? "soon" : ""}`}
                key={d.dueDate}
              >
                <strong>
                  Đến hạn {formatDay(d.dueDate)} ·{" "}
                  {dueLabel(d.dueDate).toLowerCase()}
                </strong>
                <span>{formatVnd(d.amount)}</span>
              </div>
            ))}
          </div>
        ) : (
          c.risk.level !== "low" && (
            <p className="explanation">{c.risk.explanation}</p>
          )
        )}
        <div
          className="actions"
          style={{ display: canWrite ? undefined : "none" }}
        >
          {supplier ? (
            <>
              <button
                className="primary"
                onClick={() => openEntry("payout", id)}
              >
                Ghi đã trả
              </button>
              <button onClick={() => openEntry("purchase", id)}>
                Nhập hàng chịu
              </button>
              <button
                onClick={() => {
                  const value = !localReminder;
                  setLocalReminder(value);
                  setPayableReminder(id, value);
                }}
              >
                {localReminder ? "Đã bật nhắc trước hạn" : "Đặt nhắc trước hạn"}
              </button>
            </>
          ) : (
            <>
              <button onClick={() => openEntry("credit", id)}>Ghi sổ</button>
              <button
                className="paid-button"
                onClick={() => openEntry("payment", id)}
              >
                Nhận tiền
              </button>
              <Link className="button" href={`/customers/${id}/remind`}>
                Nhắc thanh toán
              </Link>
              <button className="outline" onClick={() => setPromise(true)}>
                Hẹn thanh toán
              </button>
              <button className="outline" onClick={() => setShare(!share)}>
                Link xem sổ
              </button>
            </>
          )}
        </div>
        {supplier && (
          <p className="muted">
            {localReminder
              ? "Đã bật nhắc trong sổ này trước hạn 2 ngày."
              : "Modebt nhắc bạn trước hạn 2 ngày khi mở sổ."}{" "}
            Không gửi tin cho nhà cung cấp.
          </p>
        )}
      </div>
      {!supplier && share && <ShareLinkButton id={id} />}
      <section className="card timeline">
        <div className="timeline-head">
          <h3>
            {supplier ? "Đối chiếu theo lô hàng" : `Đối chiếu sổ ${c.name}`}
          </h3>
          {!supplier && <LastReminderNote id={id} />}
        </div>
        {supplier && schedule[0] && (
          <p className="notice">
            Cần chuẩn bị {formatVnd(schedule[0].amount)} trước ngày{" "}
            {formatDay(schedule[0].dueDate)} cho kỳ gần nhất. Các khoản đã trả
            được trừ vào kỳ hạn sớm nhất trước.
          </p>
        )}
        {!supplier &&
          promises.map((p) => (
            <div className="timeline-row" key={p.id}>
              <span className="date">{formatDay(p.dueDate)}</span>
              <div className="description">
                <strong className={p.status === "missed" ? "payable" : ""}>
                  {p.status === "missed"
                    ? "Lỡ hẹn thanh toán"
                    : p.status === "kept"
                      ? "Đã giữ hẹn"
                      : "Hẹn thanh toán"}
                </strong>
                <span className="muted">
                  Hẹn thanh toán {formatVnd(p.amount)}
                </span>
              </div>
              <span>–</span>
            </div>
          ))}
        {entries.map((e) => (
          <button
            key={e.id}
            className="entry-line"
            disabled={!!e.voidedAt}
            onClick={() => setVoided(e)}
          >
            <span className="timeline-row">
              <span className="date">{formatDay(e.occurredAt)}</span>
              <span className="description">
                <strong className={e.voidedAt ? "voided" : ""}>
                  {labels[e.kind]}
                </strong>
                <span className="muted">
                  {e.voidedAt
                    ? `Đã hủy: ${e.voidReason}`
                    : [e.note, e.dueDate ? `hạn ${formatDay(e.dueDate)}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              </span>
              <span
                className={`amount ${e.voidedAt ? "voided" : increase(e.kind) ? (supplier ? "payable" : "debt") : "positive"}`}
              >
                {increase(e.kind) ? "+" : "−"}
                {formatVnd(e.amount)}
              </span>
            </span>
          </button>
        ))}
        {!entries.length && (
          <p className="muted">
            Chưa có giao dịch. Ghi khoản đầu tiên để bắt đầu đối chiếu.
          </p>
        )}
      </section>
      {voided && (
        <VoidSheet
          entry={voided}
          onClose={() => setVoided(undefined)}
          onSaved={(replacement) => {
            if (replacement) notify(replacement, c.name);
            ledgerChanged();
          }}
        />
      )}
      {promise && (
        <PromiseSheet
          id={id}
          balance={c.balance}
          onClose={() => setPromise(false)}
          onSaved={ledgerChanged}
        />
      )}
    </section>
  );
}
