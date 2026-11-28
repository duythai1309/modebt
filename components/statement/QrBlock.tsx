"use client";
import Image from "next/image";
import { useState } from "react";
import type { Statement } from "@/lib/contracts";
import { BANKS } from "@/lib/client/banks";
import { useQrData } from "@/lib/client/useQrData";
import { qrMemo } from "@/lib/client/qr";
export function QrBlock({
  qr,
}: {
  qr: NonNullable<Statement["vietqr"]>;
  amount?: number;
}) {
  const image = useQrData(qr.payload);
  const [status, setStatus] = useState("");
  const memo = qrMemo(qr.payload);
  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`Đã sao chép ${label}`);
    } catch {
      setStatus(
        "Chưa sao chép được. Bạn có thể chọn thông tin bên dưới để chép.",
      );
    }
  }
  return (
    <div className="payment-grid">
      <section className="card">
        <h2>Thanh toán bằng MoMo</h2>
        <div className="qr-preview">
          {image.src ? (
            <Image
              src={image.src}
              unoptimized
              alt="Mã thanh toán MoMo"
              className="qr"
              width={240}
              height={240}
            />
          ) : (
            <p className="skeleton">Đang tạo mã thanh toán…</p>
          )}
          <p className="muted">
            {process.env.NEXT_PUBLIC_MOCK === "1"
              ? "Mã thanh toán MoMo mẫu · chỉ minh họa"
              : "Quét mã bằng MoMo để thanh toán"}
          </p>
        </div>
        {image.src && (
          <div>
            <a
              className="button"
              href={image.src}
              download="modebt-thanh-toan.png"
            >
              Lưu ảnh QR
            </a>
          </div>
        )}
        {image.error && (
          <p className="error" role="alert">
            {image.error}
          </p>
        )}
      </section>
      <section className="card">
        <h2>Thông tin chuyển khoản</h2>
        <p className="muted">
          Ngân hàng{" "}
          {BANKS.find((b) => b.bin === qr.bankBin)?.short ?? qr.bankBin} ·{" "}
          {qr.bankAccountName}
        </p>
        <h2>{qr.bankAccount}</h2>
        <div>
          <button onClick={() => copy(qr.bankAccount, "số tài khoản")}>
            Sao chép số tài khoản
          </button>
        </div>
        {memo && (
          <>
            <p className="muted">Nội dung chuyển khoản</p>
            <strong>{memo}</strong>
            <div>
              <button onClick={() => copy(memo, "nội dung chuyển khoản")}>
                Sao chép nội dung chuyển khoản
              </button>
            </div>
          </>
        )}
        <p className="muted">Chuyển xong, tiệm sẽ cập nhật sổ của bạn.</p>
        <p role="status">{status}</p>
      </section>
    </div>
  );
}
