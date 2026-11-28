"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
export function useQrData(payload: string | null) {
  const [image, setImage] = useState<{ payload: string; url: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!payload) return;
    let active = true;
    QRCode.toDataURL(payload, {
      width: 640,
      margin: 3,
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setImage({ payload, url });
      })
      .catch(() => {
        if (active)
          setError(
            "Chưa tạo được ảnh mã thanh toán. Bạn có thể dùng thông tin tài khoản.",
          );
      });
    return () => {
      active = false;
    };
  }, [payload]);
  return { src: image?.payload === payload ? image.url : null, error };
}
