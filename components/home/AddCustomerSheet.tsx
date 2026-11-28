"use client";
import { useState } from "react";
import { CreateCustomer, type PartyRole } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { Sheet } from "@/components/ui/Sheet";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
export function AddCustomerSheet({
  onClose,
  onSaved,
  role = "customer",
}: {
  onClose: () => void;
  onSaved: () => void;
  role?: PartyRole;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const supplier = role === "supplier";
  return (
    <Sheet
      title={supplier ? "Nhà cung cấp mới" : "Khách mới"}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const p = CreateCustomer.safeParse({
            role,
            name: f.get("name"),
            phone: f.get("phone") || null,
            note: f.get("note") || null,
          });
          if (!p.success) {
            setError(
              "Bạn điền tên và kiểm tra số điện thoại gồm 10 số, bắt đầu bằng 0.",
            );
            return;
          }
          setBusy(true);
          try {
            await api.createCustomer(p.data);
            ledgerChanged();
            onSaved();
            onClose();
          } catch {
            setError("Chưa thêm được đối tác. Bạn thử lại nhé.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {supplier ? "Tên nhà cung cấp" : "Tên khách"}
          <input
            name="name"
            required
            maxLength={60}
            autoFocus
            placeholder={
              supplier ? "Ví dụ: Gạo Đồng Xanh" : "Ví dụ: Quán cơm Bình Dân"
            }
          />
        </label>
        <label>
          Số điện thoại (không bắt buộc)
          <input name="phone" type="tel" maxLength={10} />
        </label>
        <label>
          Ghi chú
          <input name="note" maxLength={200} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {supplier ? "Lưu nhà cung cấp" : "Lưu khách"}
        </button>
      </form>
    </Sheet>
  );
}
