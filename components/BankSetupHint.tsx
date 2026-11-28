import Link from "next/link";
import { Landmark } from "lucide-react";
export function BankSetupHint() {
  return (
    <Link className="bank-hint" href="/settings">
      <Landmark size={21} aria-hidden="true" />
      <span>Thêm tài khoản để khách quét QR trả tiền</span>
    </Link>
  );
}
