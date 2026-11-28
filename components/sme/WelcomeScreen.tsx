"use client";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
import { BANKS } from "@/lib/client/banks";
import { UpdateShop } from "@/lib/contracts";
export function WelcomeScreen() {
  const [setup, setSetup] = useState(false);
  const [bank, setBank] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  async function save(form: HTMLFormElement, skip: boolean) {
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    const result = UpdateShop.safeParse({
      name,
      ...(bank && !skip
        ? {
            bankBin: f.get("bin") || null,
            bankAccount: f.get("account") || null,
            bankAccountName: String(f.get("owner") ?? "")
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/đ/gi, "d")
              .toUpperCase(),
          }
        : {}),
    });
    if (
      !name ||
      !result.success ||
      (bank && !skip && (!f.get("bin") || !f.get("account")))
    ) {
      setError("Bạn kiểm tra tên tiệm và thông tin nhận tiền nhé.");
      return;
    }
    setBusy(true);
    try {
      await api.updateShop(result.data);
      setReady(true);
      setError("");
      ledgerChanged();
    } catch {
      setError("Chưa lưu được thông tin. Bạn thử lại nhé.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="page-header">
        <div>
          <h1>Mở sổ cho tiệm</h1>
          <p>Lần đầu dùng Modebt</p>
        </div>
      </header>
      <div className="page-content">
        <section className="card welcome-choice">
          <h2>Bạn muốn bắt đầu thế nào?</h2>
          <p className="muted">
            Bắt đầu bằng tên tiệm, hoặc mở sổ mẫu để xem cách ghi sổ và nhận
            tiền.
          </p>
          <div className="actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() => setSetup(true)}
            >
              Bắt đầu sổ mới
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api.seedDemo();
                  ledgerChanged();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Đang mở sổ mẫu…" : "Xem thử với dữ liệu mẫu"}
            </button>
          </div>
        </section>
        {setup && !ready && (
          <section className="card welcome-form">
            <h2>Thiết lập sổ mới</h2>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void save(e.currentTarget, false);
              }}
            >
              <label>
                Tên cửa hàng hoặc doanh nghiệp (bắt buộc)
                <input
                  name="name"
                  required
                  maxLength={60}
                  placeholder="Ví dụ: Tạp hóa Phú Lộc"
                  autoFocus
                />
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={bank}
                  onChange={(e) => setBank(e.target.checked)}
                />
                Thêm ngân hàng nhận tiền (tùy chọn)
              </label>
              <p className="muted">
                Thêm tài khoản nhận tiền để khách mở MoMo quét mã là thanh toán
                được. Bạn có thể bổ sung sau trong Cài đặt.
              </p>
              {bank && (
                <>
                  <label>
                    Ngân hàng
                    <select name="bin">
                      <option value="">Chọn ngân hàng</option>
                      {BANKS.map((b) => (
                        <option value={b.bin} key={b.bin}>
                          {b.short}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Số tài khoản
                    <input name="account" maxLength={19} />
                  </label>
                  <label>
                    Tên chủ tài khoản
                    <input name="owner" maxLength={50} />
                  </label>
                </>
              )}
              <div className="actions">
                <button className="primary" disabled={busy}>
                  Tạo sổ
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    if (e.currentTarget.form)
                      void save(e.currentTarget.form, true);
                  }}
                >
                  Để sau · bổ sung ngân hàng
                </button>
              </div>
            </form>
          </section>
        )}
        {ready && (
          <section className="card">
            <h2>Sổ đã sẵn sàng</h2>
            <p>
              Sổ hiện có 0 khách và 0đ chưa thu. Khi bán chịu, hãy thêm tên
              khách và số tiền đầu tiên.
            </p>
          </section>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </>
  );
}
