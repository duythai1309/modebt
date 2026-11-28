"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  ChartNoAxesCombined,
  Plus,
  Search,
  UsersRound,
} from "lucide-react";
import { aging } from "@/lib/core/ledger";
import { CollectToday } from "@/components/home/CollectToday";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { ShopSetupSheet } from "@/components/home/ShopSetupSheet";
import { Welcome } from "@/components/home/Welcome";
import { TotalCard } from "@/components/home/TotalCard";
import { CustomerList } from "@/components/home/CustomerList";
import { AddCustomerSheet } from "@/components/home/AddCustomerSheet";

export default function Page() {
  const [setup, setSetup] = useState(false);
  const [started, setStarted] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"balance" | "overdue" | "risk">("risk");
  const [add, setAdd] = useState(false);
  const { openEntry, openReminder } = useLedgerActions();
  const shop = useLoad(useCallback(() => api.getShop(), []));
  const all = useLoad(useCallback(() => api.listCustomers(), []));
  const list = useLoad(
    useCallback(() => api.listCustomers({ q, sort }), [q, sort]),
  );
  const details = useLoad(
    useCallback(
      async () =>
        Promise.all(
          (await api.listCustomers()).map((c) => api.getCustomer(c.id)),
        ),
      [],
    ),
  );
  const refreshDetails = details.refresh;
  const agingById = Object.fromEntries(
    (details.data ?? []).map((d) => [
      d.customer.id,
      aging(d.entries, new Date()),
    ]),
  );
  const refreshList = list.refresh;
  const refreshAll = all.refresh;
  useEffect(() => {
    const update = () => {
      void refreshList();
      void refreshAll();
      void refreshDetails();
    };
    window.addEventListener("ledger-updated", update);
    return () => window.removeEventListener("ledger-updated", update);
  }, [refreshList, refreshAll, refreshDetails]);
  const refresh = () => {
    void refreshList();
    void refreshAll();
    void refreshDetails();
  };
  if (all.error || shop.error)
    return (
      <section className="card empty">
        <h1>Chưa mở được sổ</h1>
        <p className="error" role="alert">
          {all.error || shop.error}
        </p>
        <button
          className="primary"
          onClick={() => {
            refresh();
            void shop.refresh();
          }}
        >
          Thử lại
        </button>
      </section>
    );
  if (!all.data || !shop.data)
    return (
      <div className="stack">
        <div className="skeleton hero-skeleton">Đang mở sổ…</div>
        <div className="skeleton">Đang tìm khách quen…</div>
      </div>
    );
  if (all.data.length === 0 && !started)
    return (
      <>
        <Welcome
          onStart={() => setSetup(true)}
          onDemo={async () => {
            await api.seedDemo();
            await Promise.all([
              all.refresh(),
              list.refresh(),
              shop.refresh(),
              details.refresh(),
            ]);
          }}
        />
        {setup && (
          <ShopSetupSheet
            onClose={() => setSetup(false)}
            onSaved={async () => {
              await shop.refresh();
              setSetup(false);
              setStarted(true);
              setAdd(true);
            }}
          />
        )}
      </>
    );
  return (
    <>
      <TotalCard customers={all.data} shopName={shop.data.name} />
      <section className="card shortcut-card" aria-label="Thao tác nhanh">
        <button
          onClick={() =>
            all.data?.length ? openEntry("credit") : setAdd(true)
          }
        >
          <span className="shortcut-icon">
            <ArrowUpRight />
          </span>
          Ghi nợ
        </button>
        <button
          onClick={() =>
            all.data?.length ? openEntry("payment") : setAdd(true)
          }
        >
          <span className="shortcut-icon paid-icon">
            <ArrowDownLeft />
          </span>
          Nhận tiền
        </button>
        <button onClick={openReminder}>
          <span className="shortcut-icon">
            <BellRing />
          </span>
          Nhắc nợ
        </button>
        <Link href="/reports">
          <span className="shortcut-icon">
            <ChartNoAxesCombined />
          </span>
          Báo cáo
        </Link>
      </section>
      {details.data && <CollectToday details={details.data} />}
      <section id="khach-hang" className="customer-section">
        <div className="row section-heading">
          <h2>
            Khách quen <span className="count">{all.data.length}</span>
          </h2>
          <button className="text-button" onClick={() => setAdd(true)}>
            <Plus size={18} aria-hidden="true" /> Khách mới
          </button>
        </div>
        <div className="search-box">
          <Search size={21} aria-hidden="true" />
          <input
            aria-label="Tìm khách"
            placeholder="Tìm tên khách…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="chips sort-chips">
          {(
            [
              ["balance", "Nợ nhiều"],
              ["overdue", "Lâu nhất"],
              ["risk", "Cần thu"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              aria-pressed={sort === value}
              onClick={() => setSort(value)}
            >
              {label}
            </button>
          ))}
        </div>
        {list.error && (
          <p role="alert" className="error">
            {list.error}
          </p>
        )}
        {!list.data && !list.error && (
          <div className="skeleton">Đang mở danh sách…</div>
        )}
        {list.data?.length === 0 ? (
          <div className="card empty">
            <UsersRound size={36} className="brand-ink" aria-hidden="true" />
            <h3>{q ? "Chưa tìm thấy khách" : "Sổ mới đã sẵn sàng"}</h3>
            <p className="muted">
              {q
                ? "Thử một tên khác hoặc tìm không dấu nhé."
                : "Thêm khách đầu tiên, rồi ghi khoản nợ trong vài chạm."}
            </p>
            <button className="primary" onClick={() => setAdd(true)}>
              Thêm khách
            </button>
          </div>
        ) : (
          list.data && (
            <CustomerList customers={list.data} agingById={agingById} />
          )
        )}
      </section>
      {add && (
        <AddCustomerSheet onClose={() => setAdd(false)} onSaved={refresh} />
      )}
    </>
  );
}
