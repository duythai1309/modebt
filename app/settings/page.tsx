"use client";
import { PhoneAccount } from "@/components/PhoneAccount";
import Image from "next/image";
import { useCallback, useState } from "react";
import { UpdateShop } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { BANKS } from "@/lib/client/banks";
import { useQrData } from "@/lib/client/useQrData";
import { vietqrPayload } from "@/lib/core/vietqr";
import { Members } from "@/components/sme/Round3";
export default function Page() {
  const { data, error } = useLedgerLoad(useCallback(() => api.getShop(), []));
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const payload =
    data?.bankBin && data.bankAccount
      ? vietqrPayload({ bin: data.bankBin, account: data.bankAccount })
      : null;
  const qr = useQrData(payload);
  return (
    <>
      <header className="page-header">
        <div>
          <h1>Cài đặt</h1>
          <p>{data?.name ?? "Thông tin cửa hàng"}</p>
        </div>
      </header>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : !data ? (
        <div className="page-content">
          <p className="skeleton">Đang mở thông tin cửa hàng…</p>
        </div>
      ) : (
        <div className="settings-grid">
          <section className="card">
            <h2>Thông tin tiệm</h2>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const p = UpdateShop.safeParse({
                  name: f.get("name"),
                  bankBin: f.get("bank") || null,
                  bankAccount: f.get("account") || null,
                  bankAccountName: String(f.get("owner") ?? "")
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/đ/gi, "d")
                    .toUpperCase(),
                });
                if (!p.success) {
                  setStatus(
                    "Bạn kiểm tra tên tiệm và thông tin tài khoản nhé.",
                  );
                  return;
                }
                if (!!p.data.bankBin !== !!p.data.bankAccount) {
                  setStatus(
                    "Bạn cần chọn ngân hàng và điền số tài khoản cùng nhau.",
                  );
                  return;
                }
                setBusy(true);
                try {
                  await api.updateShop(p.data);
                  setStatus("Đã lưu thay đổi");
                  ledgerChanged();
                } catch {
                  setStatus("Chưa lưu được thay đổi. Bạn thử lại nhé.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Tên tiệm
                <input
                  name="name"
                  defaultValue={data.name}
                  required
                  maxLength={60}
                />
              </label>
              <h2>Tài khoản nhận tiền</h2>
              <label>
                Ngân hàng
                <select name="bank" defaultValue={data.bankBin ?? ""}>
                  <option value="">Chưa chọn ngân hàng</option>
                  {BANKS.map((b) => (
                    <option key={b.bin} value={b.bin}>
                      {b.short} ({b.bin})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Số tài khoản
                <input
                  name="account"
                  defaultValue={data.bankAccount ?? ""}
                  maxLength={19}
                />
              </label>
              <label>
                Tên chủ tài khoản
                <input
                  name="owner"
                  defaultValue={data.bankAccountName ?? ""}
                  maxLength={50}
                />
              </label>
              <div>
                <button className="primary" disabled={busy}>
                  Lưu thay đổi
                </button>
              </div>
              <p role="status">{status}</p>
            </form>
          </section>
          <section className="card">
            <h2>Thông tin khách nhìn thấy</h2>
            <p className="muted">
              Đối chiếu tên người nhận và số tài khoản bên dưới trước khi gửi
              sổ.
            </p>
            <div className="qr-preview">
              {qr.src ? (
                <Image
                  src={qr.src}
                  unoptimized
                  alt="Mã thanh toán MoMo xem trước"
                  width={240}
                  height={240}
                  className="qr"
                />
              ) : (
                <p className="muted">
                  {payload
                    ? "Đang tạo mã thanh toán…"
                    : "Thêm ngân hàng nhận tiền để xem trước mã thanh toán."}
                </p>
              )}
              <p className="muted">
                {process.env.NEXT_PUBLIC_MOCK === "1"
                  ? "Mã thanh toán MoMo mẫu · chỉ minh họa"
                  : "Khách có thể quét mã bằng MoMo"}
              </p>
            </div>
            <p className="muted">
              {BANKS.find((b) => b.bin === data.bankBin)?.short ?? ""} ·{" "}
              {data.bankAccount ?? "Chưa có số tài khoản"}
            </p>
            <strong>{data.bankAccountName}</strong>
            {qr.error && (
              <p className="error" role="alert">
                {qr.error}
              </p>
            )}
          </section>
          <PhoneAccount />
          <div className="r3-settings-members">
            <Members />
          </div>
        </div>
      )}
    </>
  );
}
