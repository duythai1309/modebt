"use client";
import { useEffect, useState } from "react";
import type {
  FinanceOffer,
  CashDrawer,
  Profit,
  AskBuyResponse,
  ScanLine,
  IncomingPayment,
  Member,
  Invite,
  Weekly,
} from "@/lib/contracts";
import { useRouter } from "next/navigation";
import { round3 } from "@/lib/client/round3";
import { api } from "@/lib/client/api";
import { formatVnd } from "@/lib/core/format";
import Link from "next/link";
import Image from "next/image";
import {
  Upload,
  Monitor,
  UsersRound,
  ArrowDownLeft,
  CalendarDays,
} from "lucide-react";
import { FinanceOfferCard } from "./FinanceOfferCard";
import { MoneyInput, CashflowChart, shortDate } from "./FinanceVisuals";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
import "./polish.css";
const money = (n: number | null) => (n === null ? "Chưa nhập" : formatVnd(n));
export function FinancePage() {
  const [cash, setCash] = useState<CashDrawer>();
  const [p, setP] = useState<Profit>();
  const [error, setError] = useState("");
  const [role, setRole] = useState("viewer");
  useEffect(() => {
    Promise.all([round3.cash(), round3.profit(), round3.members()])
      .then(([c, p, m]) => {
        setCash(c);
        setP(p);
        setRole(m.me.role);
      })
      .catch((e) => setError(e.message));
  }, []);
  return (
    <div className="page-content round3 r3-finance">
      <header className="r3-page-heading">
        <p>Tạp hóa · Dòng tiền</p>
        <h1>Dòng tiền cửa hàng</h1>
        <span>Giữ đủ tiền trả hàng, biết rõ phần vốn và tiền lời.</span>
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="r3-finance-grid">
        {cash && (
          <section className="card r3-drawer">
            <div className="r3-hero">
              <span>Ngăn kéo ảo</span>
              <h2>Tiền đang có {money(cash.total)}</h2>
            </div>
            <p>{cash.sentence}</p>
            <div className="r3-split" aria-label="Ba phần trong ngăn kéo">
              {[
                cash.reserveForSuppliers,
                cash.capital,
                cash.profitEstimate,
              ].map((amount, i) => (
                <span
                  key={i}
                  className={["reserve", "capital", "profit"][i]}
                  style={{
                    width: (cash.total ? (amount / cash.total) * 100 : 0) + "%",
                  }}
                />
              ))}
            </div>
            <div className="r3-drawer-values">
              {[
                ["Dành trả nhà cung cấp", cash.reserveForSuppliers],
                ["Vốn quay vòng", cash.capital],
                ["Lời ước tính", cash.profitEstimate],
              ].map(([label, amount], i) => (
                <div className="r3-value-row" key={label}>
                  <span>
                    <i
                      className={
                        "r3-dot " + ["reserve", "capital", "profit"][i]
                      }
                    />
                    {label}
                  </span>
                  <strong>{money(Number(amount))}</strong>
                </div>
              ))}
            </div>
            <p className="r3-callout">
              Trong 7 ngày tới cần chuẩn bị{" "}
              <strong>{money(cash.dueWithin7Days)}</strong> trả nhà cung cấp.
            </p>
            {role !== "viewer" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  try {
                    setCash(
                      await round3.saveCash({
                        cash: Number(f.get("cash")),
                        bank: Number(f.get("bank")),
                      }),
                    );
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <label>
                  Tiền mặt
                  <MoneyInput name="cash" initialValue={cash.cash} />
                </label>
                <label>
                  Tài khoản nhận tiền
                  <MoneyInput name="bank" initialValue={cash.bank} />
                </label>
                <button className="primary">Lưu tiền đang có</button>
                <Link className="r3-text-link" href="/ask">
                  Hỏi AI →
                </Link>
              </form>
            )}
          </section>
        )}
        {p && (
          <section className="card r3-profit-card">
            <div className="r3-hero">
              <span>Lời lỗ tháng · Ước tính</span>
              <h2>{p.sentence}</h2>
            </div>
            {[
              ["Doanh thu", p.revenue],
              ["Giá vốn", p.cogs],
              ["Chi phí cửa hàng", p.expenses],
              ["Lời ước tính", p.profit],
              ["Tháng trước", p.previousProfit],
            ].map(([label, amount]) => (
              <div className="r3-value-row" key={label}>
                <span>{label}</span>
                <strong>{money(amount as number | null)}</strong>
              </div>
            ))}
            {role !== "viewer" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  try {
                    setP(
                      await round3.saveProfit({
                        month: p.month,
                        revenue: Number(f.get("revenue")),
                        cogs: Number(f.get("cogs")),
                        expenses: Number(f.get("expenses")),
                      }),
                    );
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                {(["revenue", "cogs", "expenses"] as const).map((key, i) => (
                  <label key={key}>
                    {["Doanh thu", "Giá vốn", "Chi phí"][i]}
                    <MoneyInput name={key} initialValue={p[key] ?? 0} />
                  </label>
                ))}
                <button className="primary">Lưu số liệu tháng</button>
              </form>
            )}
          </section>
        )}
      </div>
      <FinancialOffers cash={cash} monthly={p} />
      <CashflowPreview />
    </div>
  );
}
export function FinancialOffers({
  cash,
  monthly,
}: {
  cash: CashDrawer | undefined;
  monthly: Profit | undefined;
}) {
  const [offers, setOffers] = useState<FinanceOffer[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    round3
      .offers()
      .then((value) => {
        if (active) {
          setOffers(value);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [cash, monthly]);
  return (
    <section className="card">
      <h2>Gợi ý tài chính</h2>
      {error && <p role="alert">{error}</p>}
      {!error && !offers.length && (
        <p>Chưa có gợi ý phù hợp từ số liệu hiện tại.</p>
      )}
      {offers.map((offer) => (
        <FinanceOfferCard key={offer.id} offer={offer} />
      ))}
    </section>
  );
}
function CashflowPreview() {
  const [data, setData] = useState<AskBuyResponse>();
  const [error, setError] = useState("");
  useEffect(() => {
    round3
      .ask("Lịch trả 14 ngày tới")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <section className="card">
      <h2>Dòng tiền 14 ngày tới</h2>
      {error && <p role="alert">{error}</p>}
      {data && <CashflowChart days={data.cashflow} />}
    </section>
  );
}
export { ChatPage as AskPage } from "./ChatPage";
export function ImportPage() {
  const [image, setImage] = useState<File>();
  const [preview, setPreview] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const [lines, setLines] = useState<ScanLine[]>([]);
  const [kind, setKind] = useState("book");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [canWrite, setCanWrite] = useState(false);
  useEffect(() => {
    round3
      .members()
      .then((m) => setCanWrite(m.me.role !== "viewer"))
      .catch((e) => setStatus(e.message));
  }, []);
  async function scan(image?: File) {
    if (!image || !canWrite) return;
    setImage(image);
    setPreview(URL.createObjectURL(image));
    setStatus("");
    setBusy(true);
    try {
      setLines((await round3.scan(image, kind)).lines);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page-content round3">
      <header className="r3-page-heading">
        <p>Ghi sổ từ ảnh</p>
        <h1>Nhập từ ảnh</h1>
        <span>Chụp sổ giấy hoặc phiếu giao hàng, kiểm tra rồi đưa vào sổ.</span>
      </header>
      <div className="r3-import-grid">
        <section className="card r3-import-source">
          <h2>Ảnh sổ hoặc hóa đơn</h2>
          <p>AI gợi ý, bạn kiểm tra lại</p>
          <label>
            Loại ảnh
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setLines([]);
              }}
            >
              <option value="book">Sổ cũ</option>
              <option value="invoice">Hóa đơn nhà cung cấp</option>
            </select>
          </label>
          <section
            className="r3-upload"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void scan(e.dataTransfer.files[0]);
            }}
          >
            <label>
              <Upload aria-hidden="true" size={30} />
              Kéo thả hoặc chọn ảnh
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                disabled={busy || !canWrite}
                onChange={(e) => void scan(e.target.files?.[0])}
              />
            </label>
          </section>
          {preview ? (
            <div className="r3-photo-preview">
              <Image
                src={preview}
                width={600}
                height={420}
                unoptimized
                alt="Ảnh đang được duyệt"
                onError={() => setPreview("")}
              />
            </div>
          ) : (
            <div className="r3-photo-empty">
              <p>{image?.name ?? "Trang giấy rõ nét giúp đọc chính xác hơn"}</p>
              <span>Đủ bốn góc, tránh lóa và bóng che chữ.</span>
            </div>
          )}
        </section>
        <section className="card r3-import-review">
          <h2>Duyệt kết quả đọc ảnh</h2>
          {busy && <p role="status">Đang đọc ảnh…</p>}
          <p role="status">{status}</p>
          {!lines.length && !busy && (
            <p className="r3-empty">
              Các khoản đọc được sẽ hiện tại đây để bạn kiểm tra và sửa.
            </p>
          )}
          {!!lines.length && (
            <div style={{ overflowX: "auto" }}>
              <table style={{ minWidth: 850 }}>
                <caption>Các khoản đọc từ ảnh</caption>
                <thead>
                  <tr>
                    <th>Kiểm tra</th>
                    <th>Đối tác</th>
                    <th>Số tiền</th>
                    <th>Hạn trả</th>
                    <th>Duyệt</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={i}>
                      <td>
                        <p>
                          {l.confidence < 0.6
                            ? "Cần kiểm tra chữ mờ"
                            : "Khoản " + (i + 1)}
                        </p>
                      </td>
                      <td>
                        <label>
                          Tên đối tác
                          <input
                            value={l.partyName}
                            onChange={(e) =>
                              setLines(
                                lines.map((v, j) =>
                                  j === i
                                    ? {
                                        ...v,
                                        partyName: e.target.value,
                                        partyId: null,
                                      }
                                    : v,
                                ),
                              )
                            }
                          />
                        </label>
                      </td>
                      <td>
                        <label>
                          Số tiền
                          <MoneyInput
                            value={l.amount}
                            onChange={(amount) =>
                              setLines(
                                lines.map((v, j) =>
                                  j === i ? { ...v, amount } : v,
                                ),
                              )
                            }
                          />
                        </label>
                      </td>
                      <td>
                        <label>
                          Hạn trả
                          <input
                            type="date"
                            value={l.dueDate ?? ""}
                            onChange={(e) =>
                              setLines(
                                lines.map((v, j) =>
                                  j === i
                                    ? { ...v, dueDate: e.target.value || null }
                                    : v,
                                ),
                              )
                            }
                          />
                        </label>
                      </td>
                      <td>
                        <button
                          onClick={() =>
                            setLines(lines.filter((_, j) => j !== i))
                          }
                        >
                          Bỏ dòng này
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!!lines.length && (
            <button
              className="primary r3-import-save"
              disabled={busy || lines.some((l) => !l.amount)}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await round3.import({
                    lines: lines.map((l) => ({
                      ...l,
                      amount: l.amount!,
                      occurredAt: l.date
                        ? l.date + "T00:00:00+07:00"
                        : undefined,
                    })),
                  });
                  setStatus("Đã đưa " + r.createdEntries + " khoản vào sổ");
                  setLines([]);
                  ledgerChanged();
                } catch (e) {
                  setStatus((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Đưa {lines.length} khoản vào sổ
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
/** Device-local switch that shows the "Giả lập tiền về" button on the overview. */
export function SimulateToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem("modebt-simulate") === "1";
      queueMicrotask(() => setOn(v));
    } catch {}
  }, []);
  return (
    <label className="r3-switch-row">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          try {
            localStorage.setItem(
              "modebt-simulate",
              e.target.checked ? "1" : "0",
            );
          } catch {}
        }}
      />{" "}
      Bật giả lập tiền về trên máy này
    </label>
  );
}

export function Members({ join = false }: { join?: boolean }) {
  const router = useRouter();
  const [invitation, setInvitation] = useState<Invite>();
  const [members, setMembers] = useState<Member[]>([]);
  const [owner, setOwner] = useState(false);
  const [status, setStatus] = useState("");
  async function load() {
    const m = await round3.members();
    setMembers(m.members);
    setOwner(m.me.role === "owner");
  }
  useEffect(() => {
    if (!join)
      round3
        .members()
        .then((m) => {
          setMembers(m.members);
          setOwner(m.me.role === "owner");
        })
        .catch((e) => setStatus(e.message));
  }, [join]);
  return (
    <section className="card round3 r3-members">
      <h2>{join ? "Vào sổ bằng mã mời" : "Người dùng chung"}</h2>
      {!join && (
        <p className="r3-section-intro">
          Chia sẻ sổ với máy của con hoặc quầy phụ, chọn quyền phù hợp cho từng
          máy.
        </p>
      )}
      <p role="status">{status}</p>
      {join ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await round3.join(
                String(new FormData(e.currentTarget).get("code")),
              );
              router.push("/so");
            } catch (e) {
              setStatus((e as Error).message);
            }
          }}
        >
          <label>
            Mã mời 6 số
            <input
              name="code"
              pattern="[0-9]{6}"
              inputMode="numeric"
              required
            />
          </label>
          <button className="primary">Vào sổ</button>
        </form>
      ) : (
        <>
          {members.map((m) => (
            <div className="r3-member-row" key={m.id}>
              <span className="r3-device-icon">
                <Monitor size={24} aria-hidden="true" />
              </span>
              <p>
                <strong>{m.label}</strong>
                <span className="r3-role">
                  {m.role === "owner"
                    ? "Chủ tiệm"
                    : m.role === "editor"
                      ? "Xem và ghi sổ"
                      : "Chỉ xem"}
                </span>
              </p>
              {owner && m.role !== "owner" && (
                <>
                  <button
                    onClick={async () => {
                      try {
                        await round3.change(
                          m.id,
                          m.role === "viewer" ? "editor" : "viewer",
                        );
                        await load();
                      } catch (e) {
                        setStatus((e as Error).message);
                      }
                    }}
                  >
                    Đổi quyền
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await round3.remove(m.id);
                        await load();
                      } catch (e) {
                        setStatus((e as Error).message);
                      }
                    }}
                  >
                    Xóa quyền truy cập
                  </button>
                </>
              )}
            </div>
          ))}
          {owner && (
            <form
              className="r3-invite-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  const invite = await round3.invite(
                    String(f.get("role")),
                    String(f.get("label")),
                  );
                  setInvitation(invite);
                  setStatus("Đã tạo mã mời");
                } catch (e) {
                  setStatus((e as Error).message);
                }
              }}
            >
              <label>
                Tên thiết bị
                <input name="label" required maxLength={40} />
              </label>
              <label>
                Quyền
                <select name="role">
                  <option value="viewer">Chỉ xem</option>
                  <option value="editor">Xem và ghi sổ</option>
                </select>
              </label>
              <button className="primary">Tạo mã mời</button>
            </form>
          )}
        </>
      )}
      {invitation && (
        <div className="r3-invitation">
          <UsersRound size={24} aria-hidden="true" />
          <h3>Mời thiết bị vào sổ</h3>
          <strong className="r3-invite-code">{invitation.code}</strong>
          <p>Có hiệu lực 24 giờ · Chỉ chia sẻ với người bạn cho phép xem sổ.</p>
          <a href={invitation.url}>{invitation.url}</a>
        </div>
      )}
    </section>
  );
}
export function Incoming() {
  const [undo, setUndo] = useState<string>();
  const [rows, setRows] = useState<IncomingPayment[]>([]);
  const [weekly, setWeekly] = useState<Weekly>();
  const [status, setStatus] = useState("");
  const [simulate, setSimulate] = useState(false);
  const [canWrite, setCanWrite] = useState(false);
  useEffect(() => {
    Promise.all([
      round3.incoming(),
      round3.weekly(),
      api.getShop(),
      round3.members(),
    ])
      .then(([r, w, s, m]) => {
        setCanWrite(m.me.role !== "viewer");
        setRows(r);
        setWeekly(w);
        setSimulate(
          s.name === "Tạp hóa Phú Lộc" ||
            localStorage.getItem("modebt-simulate") === "1",
        );
      })
      .catch((e) => setStatus(e.message));
  }, []);
  return (
    <div className="round3 r3-dashboard-grid">
      <section className="card r3-incoming">
        <header className="r3-card-heading">
          <ArrowDownLeft size={24} aria-hidden="true" />
          <h2>Tiền về chờ gạch sổ</h2>
        </header>
        <p className="r3-section-intro">
          Đối chiếu chuyển khoản và xác nhận khoản khách đã thanh toán.
        </p>
        {undo && (
          <button
            onClick={async () => {
              try {
                await api.voidEntry(undo, {
                  reason: "Hoàn tác gạch sổ từ tiền về",
                });
                setUndo(undefined);
                ledgerChanged();
                setStatus("Đã hoàn tác khoản nhận tiền");
              } catch (e) {
                setStatus((e as Error).message);
              }
            }}
          >
            Hoàn tác gạch sổ
          </button>
        )}
        <p role="status">{status}</p>
        {simulate && canWrite && (
          <button
            onClick={async () => {
              try {
                await round3.simulate();
                setRows(await round3.incoming());
              } catch (e) {
                setStatus((e as Error).message);
              }
            }}
          >
            Giả lập tiền về
          </button>
        )}
        {rows.map((r) => (
          <div className="r3-payment" key={r.id}>
            <span className="r3-payment-label">
              {r.confident ? "Khớp với sổ" : "Cần bạn đối chiếu"}
            </span>
            <h3>{money(r.amount)}</h3>
            <p className="r3-payment-memo">Nội dung chuyển khoản · {r.memo}</p>
            <p>AI gợi ý, bạn kiểm tra lại</p>
            {canWrite &&
              r.candidates.map((c) => (
                <button
                  className={
                    r.confident && c.score >= 0.8 ? "primary" : "outline"
                  }
                  key={c.customerId}
                  onClick={async () => {
                    try {
                      const result = await round3.confirm(r.id, c.customerId);
                      setUndo(result.entry?.id);
                      setRows(await round3.incoming());
                      ledgerChanged();
                    } catch (e) {
                      setStatus((e as Error).message);
                    }
                  }}
                >
                  Xác nhận {c.name}
                </button>
              ))}
            <button
              onClick={async () => {
                try {
                  await round3.confirm(r.id, null);
                  setRows(await round3.incoming());
                } catch (e) {
                  setStatus((e as Error).message);
                }
              }}
            >
              Không phải tiền của khách
            </button>
          </div>
        ))}
        {!rows.length && (
          <p className="r3-empty">
            Các khoản tiền về chờ xác nhận sẽ hiện ở đây.
          </p>
        )}
      </section>
      {weekly && (
        <section className="card r3-weekly">
          <header className="r3-card-heading">
            <CalendarDays size={24} aria-hidden="true" />
            <h2>Tóm tắt tuần</h2>
          </header>
          <p className="r3-section-intro">
            {shortDate(weekly.weekStart)} – {shortDate(weekly.weekEnd)}
          </p>
          <div className="r3-week-metrics">
            <div>
              <span>Đã thu</span>
              <strong>{money(weekly.collected)}</strong>
            </div>
            <div>
              <span>Đã trả nhà cung cấp</span>
              <strong>{money(weekly.paidSuppliers)}</strong>
            </div>
          </div>
          <h3>Nên thu trước tuần này</h3>
          {weekly.collectFirst.slice(0, 3).map((c) => (
            <div className="r3-value-row" key={c.id}>
              <span>{c.name}</span>
              <strong>{money(c.balance)}</strong>
            </div>
          ))}
          {!!weekly.dueSoon.length && (
            <>
              <h3>Khoản sắp đến hạn</h3>
              {weekly.dueSoon.map((d, i) => (
                <div className="r3-value-row" key={d.supplierId + "-" + i}>
                  <span>
                    {shortDate(d.dueDate)} · {d.supplierName}
                  </span>
                  <strong>{money(d.amount)}</strong>
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}
