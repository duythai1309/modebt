import { Suspense } from "react";
import type { Statement } from "@/lib/contracts";
import { MockStatement } from "@/components/statement/MockStatement";
import { StatementView } from "@/components/statement/StatementView";
import { loadStatement } from "@/lib/server/public-statement";
import { HttpError } from "@/lib/server/http";
export const metadata = {
  title: "Bản đối chiếu · Modebt",
  robots: { index: false, follow: false },
};
async function Content({
  params,
}: {
  params: Promise<{
    token: string;
  }>;
}) {
  const { token } = await params;
  if (process.env.NEXT_PUBLIC_MOCK === "1")
    return <MockStatement token={token} />;
  let statement: Statement | undefined;
  let missing = false;
  try {
    statement = await loadStatement(token);
  } catch (e) {
    missing = e instanceof HttpError && e.status === 404;
  }
  if (!statement)
    return (
      <section className="card">
        <h1>{missing ? "Link không còn hiệu lực" : "Chưa mở được sổ"}</h1>
        <p>Bạn thử lại hoặc nhờ tiệm gửi link xem sổ mới nhé.</p>
      </section>
    );
  return <StatementView statement={statement} />;
}

export default function Page(props: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<p className="skeleton">Đang mở sổ…</p>}>
      <Content {...props} />
    </Suspense>
  );
}
