"use client";
import { useEffect, useState } from "react";
import type { IncomingPayment, Member, Invite, Weekly } from "@/lib/contracts";
import { useRouter } from "next/navigation";
import { round3 } from "@/lib/client/round3";
import { api } from "@/lib/client/api";
import { formatVnd } from "@/lib/core/format";
import { Monitor, UsersRound, ArrowDownLeft, CalendarDays } from "lucide-react";
import { shortDate } from "./FinanceVisuals";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
const money = (n: number | null) => (n === null ? "Chưa nhập" : formatVnd(n));
export { ChatPage as AskPage } from "./ChatPage";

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
