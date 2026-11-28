"use client";
import { useState } from "react";
import { Store, Landmark } from "lucide-react";
import { UpdateShop } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { BANKS } from "@/lib/client/banks";
import { Sheet } from "@/components/ui/Sheet";
export function ShopSetupSheet({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [bank, setBank] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(form: HTMLFormElement, skip: boolean) {
    const f = new FormData(form);
    const name = String(f.get("name") ?? "").trim();
    const result = UpdateShop.safeParse({
      name,
      ...(bank && !skip
        ? {
            bankBin: f.get("bank") || null,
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
      (bank && !skip && (!f.get("bank") || !f.get("account")))
    ) {
      setError("Bạn điền tên tiệm và kiểm tra thông tin ngân hàng nhé.");
      return;
    }
    setBusy(true);
    try {
      await api.updateShop(result.data);
      await onSaved();
    } catch {
      setError("Chưa lưu được thông tin tiệm. Bạn thử lại nhé.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Mở sổ cho tiệm bạn" onClose={onClose}>
      <div className="setup-icon" aria-hidden="true">
        <Store size={32} />
      </div>
      <p className="muted">Chỉ một bước nhỏ, rồi mình bắt đầu ghi sổ.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save(e.currentTarget, false);
        }}
      >
        <label>
          Tên tiệm
          <input
            name="name"
            required
            maxLength={60}
            placeholder="Ví dụ: Tạp hóa Phú Lộc"
            autoFocus
          />
        </label>
        <button
          type="button"
          className="soft-button"
          aria-expanded={bank}
          onClick={() => setBank(!bank)}
        >
          <Landmark size={21} aria-hidden="true" />
          {bank ? "Ẩn thông tin ngân hàng" : "Thêm tài khoản ngân hàng"}
        </button>
        {bank && (
          <>
            <label>
              Ngân hàng
              <select name="bank">
                <option value="">Chọn ngân hàng</option>
                {BANKS.map((b) => (
                  <option key={b.bin} value={b.bin}>
                    {b.short}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Số tài khoản
              <input name="account" inputMode="numeric" maxLength={19} />
            </label>
            <label>
              Tên chủ tài khoản
              <input
                name="owner"
                maxLength={50}
                placeholder="IN HOA, không dấu"
              />
            </label>
          </>
        )}
        <p className="muted">
          Có thể thêm ngân hàng sau trong Cài đặt để khách quét QR trả tiền.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {bank && (
          <button disabled={busy} className="primary">
            Lưu và bắt đầu
          </button>
        )}
        <button
          type="button"
          className={bank ? "" : "primary"}
          disabled={busy}
          onClick={(e) => {
            const form = e.currentTarget.form;
            if (form) void save(form, true);
          }}
        >
          Để sau
        </button>
      </form>
    </Sheet>
  );
}
