"use client";
import Image from "next/image";
import { Copy, Download, ScanLine } from "lucide-react";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Statement } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { BANKS } from "@/lib/client/banks";
import { qrMemo } from "@/lib/client/qr";
export function QrBlock({
  qr,
  amount,
}: {
  qr: NonNullable<Statement["vietqr"]>;
  amount: number;
}) {
  const memo = qrMemo(qr.payload);
  const [status, setStatus] = useState("");
  const [image, setImage] = useState<{ payload: string; url: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qr.payload, {
      width: 640,
      margin: 3,
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setImage({ payload: qr.payload, url });
      })
      .catch(() => {
        if (active)
          setError(
            "Chưa tạo được ảnh QR. Bạn có thể sao chép thông tin chuyển khoản.",
          );
      });
    return () => {
      active = false;
    };
  }, [qr.payload]);
  const src = image?.payload === qr.payload ? image.url : null;
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(`Đã chép ${label}`);
    } catch {
      setStatus("Chưa sao chép được. Bạn chọn thông tin bên dưới để chép nhé.");
    }
  }
  return (
    <section className="card qr-card" data-testid="payment-qr">
      <h2>
        <ScanLine size={23} aria-hidden="true" />
        Quét QR trả tiền cho tiệm
      </h2>
      <p className="qr-amount">{formatVnd(amount)}</p>
      {src ? (
        <Image
          unoptimized
          className="qr"
          src={src}
          alt="Mã VietQR thanh toán"
          width={260}
          height={260}
        />
      ) : (
        <p className="skeleton">Đang tạo ảnh QR…</p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="stack qr-actions">
        {src && (
          <a className="button primary" href={src} download="so-no-vietqr.png">
            <Download size={20} aria-hidden="true" />
            Lưu ảnh QR
          </a>
        )}
        <button
          className="soft-button"
          onClick={() => copy(qr.bankAccount, "số tài khoản")}
        >
          <Copy size={19} aria-hidden="true" />
          Sao chép số tài khoản
        </button>
        {memo && (
          <button
            className="soft-button"
            onClick={() => copy(memo, "nội dung chuyển khoản")}
          >
            <Copy size={19} aria-hidden="true" />
            Sao chép nội dung chuyển khoản
          </button>
        )}
        <p role="status">{status}</p>
        <strong>
          {BANKS.find((b) => b.bin === qr.bankBin)?.short ?? qr.bankBin}
        </strong>
        <div>
          Số tài khoản: <strong>{qr.bankAccount}</strong>
        </div>
        <div>{qr.bankAccountName}</div>
        {memo && (
          <div>
            Nội dung: <strong>{memo}</strong>
          </div>
        )}
        <p className="notice">Chuyển xong, tiệm sẽ cập nhật sổ của bạn</p>
        <p className="muted">
          Kiểm tra tên người nhận và nội dung chuyển khoản trong ứng dụng ngân
          hàng trước khi trả.
        </p>
      </div>
    </section>
  );
}
