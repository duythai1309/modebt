"use client";
import Image from "next/image";
import { useCallback, useState } from "react";
import { UpdateShop } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { MOMO_BIN } from "@/lib/client/banks";
import { useQrData } from "@/lib/client/useQrData";
import { vietqrPayload } from "@/lib/core/vietqr";
import { openNewDemoLedger } from "@/lib/client/new-demo";
import { Members, SimulateToggle } from "@/components/sme/Round3";
import { PhoneLinkCard } from "@/components/LoginForm";
import "./settings.css";
export default function Page() {
  const { data, error } = useLedgerLoad(useCallback(() => api.getShop(), []));
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [openingDemo, setOpeningDemo] = useState(false);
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
          <div className="settings-row">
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
                  if (!p.data.bankAccount) p.data.bankBin = null;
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
                <h2 className="settings-subhead">Tài khoản nhận tiền</h2>
                <input type="hidden" name="bank" value={MOMO_BIN} />
                <div className="settings-wallet">
                  <span className="settings-wallet-badge" aria-hidden="true">
                    MoMo
                  </span>
                  <span>
                    <strong>Ví MoMo</strong>
                    <small>Khách quét mã bằng MoMo để trả nợ</small>
                  </span>
                </div>
                <label>
                  Số tài khoản MoMo
                  <input
                    name="account"
                    autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="VD: PSP2633718500000117"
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
            <section className="card settings-qr-card">
              <h2>Mã MoMo khách nhìn thấy</h2>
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
                      : "Thêm số tài khoản MoMo để xem trước mã thanh toán."}
                  </p>
                )}
                <p className="muted">
                  {process.env.NEXT_PUBLIC_MOCK === "1"
                    ? "Mã thanh toán MoMo mẫu · chỉ minh họa"
                    : "Khách có thể quét mã bằng MoMo"}
                </p>
              </div>
              <div className="settings-qr-meta">
                <span className="muted">
                  Ví MoMo · {data.bankAccount ?? "Chưa có số tài khoản"}
                </span>
                <strong>{data.bankAccountName}</strong>
              </div>
              {qr.error && (
                <p className="error" role="alert">
                  {qr.error}
                </p>
              )}
            </section>
          </div>
          <div className="settings-row">
            <PhoneLinkCard />
            <section className="card">
              <h2>Thử nghiệm trên máy này</h2>
              <p>
                Hiện nút “Giả lập tiền về” ở Tổng quan để thử tự gạch sổ khi
                khách chuyển khoản. Chỉ áp dụng trên trình duyệt này.
              </p>
              <SimulateToggle />
            </section>
            {process.env.NODE_ENV !== "production" &&
              process.env.NEXT_PUBLIC_MOCK !== "1" && (
                <section className="card">
                  <h2>Sổ mẫu cho môi trường dev</h2>
                  <p>
                    Mở phiên ẩn danh và sổ mẫu mới để thử toàn bộ tính năng. Dữ
                    liệu sổ hiện tại vẫn được giữ.
                  </p>
                  <button
                    className="primary"
                    disabled={openingDemo}
                    onClick={async () => {
                      if (
                        openingDemo ||
                        !window.confirm(
                          "Bạn sẽ chuyển sang phiên ẩn danh và sổ mẫu mới. Dữ liệu sổ hiện tại vẫn được giữ. Tiếp tục?",
                        )
                      )
                        return;
                      setOpeningDemo(true);
                      try {
                        await openNewDemoLedger();
                      } catch (error) {
                        window.alert(
                          "Chưa mở được đầy đủ sổ mẫu mới. " +
                            (error instanceof Error
                              ? error.message
                              : "Bạn thử lại nhé."),
                        );
                      } finally {
                        // Full navigation drops every component/cache from the previous
                        // identity, including when the new session's seeding failed.
                        window.location.assign(
                          new URL("/so", window.location.origin).href,
                        );
                      }
                    }}
                  >
                    {openingDemo ? "Đang mở sổ mẫu mới…" : "Mở sổ mẫu mới"}
                  </button>
                </section>
              )}
          </div>
          <div className="r3-settings-members">
            <Members />
          </div>
        </div>
      )}
    </>
  );
}
