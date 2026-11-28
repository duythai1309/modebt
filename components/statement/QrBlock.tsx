"use client";
import Image from "next/image";
import { Copy, ScanLine } from "lucide-react";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Statement } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { BANKS } from "@/lib/client/banks";
function field(payload: string, wanted: string): string | null {
  let i = 0;
  while (i + 4 <= payload.length) {
    const tag = payload.slice(i, i + 2);
    const length = Number(payload.slice(i + 2, i + 4));
    if (
      !Number.isInteger(length) ||
      length < 0 ||
      i + 4 + length > payload.length
    )
      return null;
    const value = payload.slice(i + 4, i + 4 + length);
    if (tag === wanted) return value;
    i += 4 + length;
  }
  return null;
}
export function QrBlock({
  qr,
  amount,
}: {
  qr: NonNullable<Statement["vietqr"]>;
  amount: number;
}) {
  const memo = field(field(qr.payload, "62") ?? "", "08");
  const [copyStatus, setCopyStatus] = useState("");
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qr.payload, {
      width: 320,
      margin: 3,
      errorCorrectionLevel: "M",
    }).then((url) => {
      if (active) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [qr.payload]);
  return (
    <section className="card qr-card">
      <h2>
        <ScanLine size={23} aria-hidden="true" /> Chuyển khoản cho tiệm
      </h2>
      {src && (
        <Image
          unoptimized
          className="qr"
          src={src}
          alt="Mã VietQR thanh toán"
          width={240}
          height={240}
        />
      )}
      <div className="stack">
        <strong>
          {BANKS.find((b) => b.bin === qr.bankBin)?.short ?? qr.bankBin}
        </strong>
        <div>
          Số tài khoản: <strong>{qr.bankAccount}</strong>
        </div>
        <div>{qr.bankAccountName}</div>
        <button
          className="soft-button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(qr.bankAccount);
              setCopyStatus("Đã chép số tài khoản");
            } catch {
              setCopyStatus(
                "Chưa chép được. Bạn chọn và sao chép số tài khoản phía trên nhé.",
              );
            }
          }}
        >
          <Copy size={19} aria-hidden="true" /> Sao chép số tài khoản
        </button>
        <p role="status">{copyStatus}</p>
        <div>
          Số tiền: <strong>{formatVnd(amount)}</strong>
        </div>
        {memo && (
          <div>
            Nội dung: <strong>{memo}</strong>
          </div>
        )}
        <p className="muted">
          Kiểm tra tên người nhận và nội dung chuyển khoản trong ứng dụng ngân
          hàng trước khi trả.
        </p>
      </div>
    </section>
  );
}
