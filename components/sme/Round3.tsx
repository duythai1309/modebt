"use client";
import { useEffect, useState } from "react";
import type {
  CashDrawer,
  Profit,
  AskBuyResponse,
  ScanLine,
  IncomingPayment,
  Member,
  Weekly,
} from "@/lib/contracts";
import { useRouter } from "next/navigation";
import { round3 } from "@/lib/client/round3";
import { api } from "@/lib/client/api";
import { formatVnd } from "@/lib/core/format";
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
    <div className="page-content round3">
      <h1>Dòng tiền cửa hàng</h1>
      <p role="alert">{error}</p>
      {cash && (
        <section className="card">
          <h2>Tiền đang có {money(cash.total)}</h2>
          <p>{cash.sentence}</p>
          <p>
            Trả nhà cung cấp {money(cash.reserveForSuppliers)} · Vốn quay vòng{" "}
            {money(cash.capital)} · Lời ước tính {money(cash.profitEstimate)}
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
                <input
                  name="cash"
                  type="number"
                  min="0"
                  step="1"
                  required
                  defaultValue={cash.cash}
                />
              </label>
              <label>
                Tài khoản nhận tiền
                <input
                  name="bank"
                  type="number"
                  min="0"
                  step="1"
                  required
                  defaultValue={cash.bank}
                />
              </label>
              <button>Lưu tiền đang có</button>
            </form>
          )}
        </section>
      )}
      {p && (
        <section className="card">
          <h2>{p.sentence}</h2>
          <p>
            Doanh thu {money(p.revenue)} · Giá vốn {money(p.cogs)} · Chi phí{" "}
            {money(p.expenses)}
          </p>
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
                  <input
                    name={key}
                    type="number"
                    min="0"
                    step="1"
                    required
                    defaultValue={p[key] ?? 0}
                  />
                </label>
              ))}
              <button>Lưu số liệu tháng</button>
            </form>
          )}
        </section>
      )}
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
      {data?.cashflow.map((d) => (
        <p key={d.date}>
          {d.date} · Dự kiến thu {money(d.inflow)} · Cần trả {money(d.outflow)}
        </p>
      ))}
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
          <input
            name="question"
            defaultValue="Nhập thêm 8 triệu bánh kẹo Tết được không?"
            required
            maxLength={300}
          />
        </label>
        <button disabled={busy}>Xem gợi ý</button>
      </form>
      <p role="alert">{error}</p>
      {result && (
        <section className="card">
          <p>AI gợi ý, bạn kiểm tra lại</p>
          <h2>{result.headline}</h2>
          <p>Khoản gợi ý ước tính {money(result.suggestedAmount)}</p>
          {result.reasons.map((r) => (
            <p key={r}>{r}</p>
          ))}
          <h3>Dòng tiền 14 ngày tới</h3>
          {result.cashflow.map((d) => (
            <p key={d.date}>
              {d.date} · Dự kiến thu {money(d.inflow)} · Cần trả{" "}
              {money(d.outflow)}
            </p>
          ))}
          {result.paylaterSuggested && (
            <details>
              <summary>Thông tin trả sau nhập hàng</summary>
              <p>
                Hạn mức [Đang cập nhật] · Phí [Đang cập nhật] · Lãi [Đang cập
                nhật]
              </p>
              <p>
                Điều kiện do đơn vị cung cấp dịch vụ quyết định. Chỉ cân nhắc
                khi chắc có thể trả đúng hạn.
              </p>
            </details>
          )}
          <button onClick={() => setResult(undefined)}>
            Bỏ gợi ý và sửa câu hỏi
          </button>
        </section>
      )}
    </section>
  );
}
export function ImportPage() {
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
      <h1>Nhập từ ảnh</h1>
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
        className="card"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void scan(e.dataTransfer.files[0]);
        }}
      >
        <label>
          Kéo thả hoặc chọn ảnh
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            disabled={busy || !canWrite}
            onChange={(e) => void scan(e.target.files?.[0])}
          />
        </label>
      </section>
      {busy && <p>Đang đọc ảnh…</p>}
      <p role="status">{status}</p>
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
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={l.amount ?? ""}
                      onChange={(e) =>
                        setLines(
                          lines.map((v, j) =>
                            j === i
                              ? { ...v, amount: Number(e.target.value) }
                              : v,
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
                    onClick={() => setLines(lines.filter((_, j) => j !== i))}
                  >
                    Bỏ dòng này
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!!lines.length && (
        <button
          disabled={busy || lines.some((l) => !l.amount)}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await round3.import({
                lines: lines.map((l) => ({
                  ...l,
                  amount: l.amount!,
                  occurredAt: l.date ? l.date + "T00:00:00+07:00" : undefined,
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
    </div>
  );
}
export function Members({ join = false }: { join?: boolean }) {
  const router = useRouter();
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
    <section className="card">
      <h2>{join ? "Vào sổ bằng mã mời" : "Người dùng chung"}</h2>
      {!join && (
        <label>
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
          <button>Vào sổ</button>
        </form>
      ) : (
        <>
          {members.map((m) => (
            <div key={m.id}>
              <p>
                {m.label} ·{" "}
                {m.role === "owner"
                  ? "Chủ tiệm"
                  : m.role === "editor"
                    ? "Xem và ghi sổ"
                    : "Chỉ xem"}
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
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  const invite = await round3.invite(
                    String(f.get("role")),
                    String(f.get("label")),
                  );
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
              <button>Tạo mã mời</button>
            </form>
          )}
        </>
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
    <section className="card">
      <h2>Tiền về chờ gạch sổ</h2>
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
        <div key={r.id}>
          <h3>
            {money(r.amount)} · {r.memo}
          </h3>
          <p>AI gợi ý, bạn kiểm tra lại</p>
          {canWrite &&
            r.candidates.map((c) => (
              <button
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
      {weekly && (
        <>
          <h2>Tóm tắt tuần</h2>
          <p>
            Đã thu {money(weekly.collected)} · Đã trả nhà cung cấp{" "}
            {money(weekly.paidSuppliers)}
          </p>
          {weekly.collectFirst.map((c) => (
            <p key={c.id}>
              {c.name} · nên thu {money(c.balance)}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
