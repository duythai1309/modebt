import { Suspense } from "react";
import { PartyBook } from "@/components/sme/PartyBook";
type Props = { params: Promise<{ id: string }> };
async function Content({ params }: Props) {
  const { id } = await params;
  return <PartyBook role="supplier" initialId={id} />;
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="skeleton">Đang mở sổ nhà cung cấp…</p>}>
      <Content {...props} />
    </Suspense>
  );
}
