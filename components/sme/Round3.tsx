"use client";
import { useEffect, useState } from "react";
import type {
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
  FileImage,
  Monitor,
  UsersRound,
  ArrowDownLeft,
  CalendarDays,
} from "lucide-react";
import { MoneyInput, CashflowChart, shortDate } from "./FinanceVisuals";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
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
      <div className="r3-finance-grid">
        <p role="alert">{error}</p>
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
                  Hỏi trước khi nhập hàng →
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
      <CashflowPreview />
    </div>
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
      <p role="alert">{error}</p>
      {data && <CashflowChart days={data.cashflow} />}
    </section>
  );
}
export function AskPage({ compact = false }: { compact?: boolean }) {
  const [result, setResult] = useState<AskBuyResponse>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="page-content round3">
      {!compact && <h1>Hỏi trước khi nhập hàng</h1>}
      <div className="r3-ask-grid">
        <section className="card r3-question">
          <h2>Bạn muốn nhập gì?</h2>
          <p>
            Nhập tên hàng và số tiền dự kiến để đối chiếu với lịch thu, trả.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                setResult(
                  await round3.ask(
                    String(new FormData(e.currentTarget).get("question")),
                  ),
                );
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Câu hỏi nhập hàng
              <textarea
                rows={4}
                name="question"
                defaultValue="Nhập thêm 8 triệu bánh kẹo Tết được không?"
                required
                maxLength={300}
              />
            </label>
            <button className="primary" disabled={busy}>
              {busy ? "Đang phân tích…" : "Xem gợi ý"}
            </button>
          </form>
        </section>
        <div className="r3-analysis">
          <p role="alert">{error}</p>
          {result && (
            <section className="card">
              <div className="r3-hero">
                <span>Ước tính theo sổ hôm nay</span>
                <h2>{result.headline}</h2>
              </div>
              <p>AI gợi ý, bạn kiểm tra lại</p>
              <div className="r3-suggestion">
                <span>Khoản gợi ý ước tính</span>
                <strong>{money(result.suggestedAmount)}</strong>
              </div>
              <h3>Các số cần nhìn</h3>
              {result.reasons.map((r) => (
                <p className="r3-reason" key={r}>
                  {r}
                </p>
              ))}
              <h3>Dòng tiền 14 ngày tới</h3>
              <CashflowChart days={result.cashflow} />
              {result.paylaterSuggested && (
                <details className="r3-paylater">
                  <summary>Thông tin trả sau nhập hàng</summary>
                  <h3>Cân nhắc cho đợt nhập tiếp theo</h3>
                  <p>
                    Hạn mức [Đang cập nhật] · Phí [Đang cập nhật] · Lãi [Đang
                    cập nhật]
                  </p>
                  <p>
                    Điều kiện do đơn vị cung cấp dịch vụ quyết định. Chỉ cân
                    nhắc khi chắc có thể trả đúng hạn.
                  </p>
                </details>
              )}
              <button onClick={() => setResult(undefined)}>
                Bỏ gợi ý và sửa câu hỏi
              </button>
            </section>
          )}
          {!result && (
            <section className="card r3-analysis-empty">
              <h2>Đối chiếu trước khi nhập</h2>
              <p>
                Gợi ý sẽ dựa trên tiền đang có, lịch trả nhà cung cấp và các
                khoản khách chưa thanh toán.
              </p>
              <span>Chủ tiệm quyết định sau khi kiểm tra các con số.</span>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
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
              <FileImage size={44} aria-hidden="true" />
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
      {!join && (
        <label className="r3-switch-row">
          <input
            type="checkbox"
            onChange={(e) =>
              localStorage.setItem(
                "modebt-simulate",
                e.target.checked ? "1" : "0",
              )
            }
          />{" "}
          Bật giả lập tiền về trên máy này
        </label>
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
                  setStatus(
                    "Mã " +
                      invite.code +
                      " · Có hiệu lực 24 giờ · " +
                      invite.url,
                  );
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
                  className={r.confident ? "primary" : "outline"}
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
          {weekly.collectFirst.map((c) => (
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
