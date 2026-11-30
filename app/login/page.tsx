import { Suspense } from "react";
import { LoginForm } from "@/components/LoginForm";
export default function Page() {
  return (
    <section className="card">
      <p className="eyebrow">CHÀO CHỦ TIỆM</p>
      <h1>Mở sổ bằng số điện thoại</h1>
      <p className="muted">Dùng cùng số điện thoại trên web và ứng dụng Modebt.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </section>
  );
}
