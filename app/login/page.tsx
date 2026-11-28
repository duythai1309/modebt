import { Suspense } from "react";
import { LoginForm } from "@/components/LoginForm";
export default function Page() {
  return (
    <section className="card">
      <p className="eyebrow">CHÀO CHỦ TIỆM</p>
      <h1>Sổ nhỏ, an tâm lớn.</h1>
      <p className="muted">Ghi sổ rõ ràng, giữ trọn tình quen.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </section>
  );
}
