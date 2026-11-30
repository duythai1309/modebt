import { FinanceOffers } from "../../components/FinanceOfferCard";
import { useCallback, useState } from "react";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  Field,
  ErrorNote,
} from "../../components/ui";
import {
  Hero,
  Row,
  Fold,
  AiNote,
  useResource,
  ResourceState,
} from "../../components/r3";
import { useLedger } from "../../lib/state";
import { api } from "../../lib/client";
import { vndInput, formatVnd, today } from "../../lib/format";
import { UpdateProfit } from "../../shared/contracts";
export default function Profit() {
  const { data, canWrite, notify } = useLedger();
  const [month, setMonth] = useState(today().slice(0, 7));
  const load = useResource(
    useCallback(() => api.getProfit(month), [month]),
    data,
  );
  const [revenue, setRevenue] = useState("");
  const [cogs, setCogs] = useState("");
  const [expenses, setExpenses] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setError("");
    if (!revenue.trim() || !cogs.trim() || !expenses.trim()) {
      setError("Điền đủ doanh thu, giá vốn và chi phí; có thể nhập 0.");
      return;
    }
    let body;
    try {
      body = UpdateProfit.safeParse({
        month,
        revenue: vndInput(revenue),
        cogs: vndInput(cogs),
        expenses: vndInput(expenses),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Số tiền chưa hợp lệ.");
      return;
    }
    if (!body.success) {
      setError("Tháng dùng YYYY-MM, số tiền là số nguyên không âm.");
      return;
    }
    setBusy(true);
    try {
      await api.updateProfit(body.data);
      load.reload();
      notify("Đã lưu số liệu tháng.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được.");
    } finally {
      setBusy(false);
    }
  }
  const p = load.value;
  return (
    <Page>
      <Title title="Lời lỗ tháng" />
      <Field
        label="Tháng (YYYY-MM)"
        value={month}
        maxLength={7}
        onChangeText={setMonth}
      />
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      {p && (
        <>
          <Hero label="Lời lỗ · Ước tính" value={p.sentence} />
          <Card>
            <T weight="bold" style={{ fontSize: 20 }}>
              Từ doanh thu đến tiền lời
            </T>
            <Row
              name="Doanh thu"
              value={p.revenue === null ? "Chưa nhập" : formatVnd(p.revenue)}
            />
            <Row
              name="Giá vốn"
              value={p.cogs === null ? "Chưa nhập" : formatVnd(p.cogs)}
            />
            <Row
              name="Chi phí cửa hàng"
              value={p.expenses === null ? "Chưa nhập" : formatVnd(p.expenses)}
            />
            <Row
              name="Lời ước tính"
              value={
                p.profit === null ? "Chưa có số liệu" : formatVnd(p.profit)
              }
            />
            <Row
              name="Tháng trước"
              value={
                p.previousProfit === null
                  ? "Chưa có số liệu"
                  : formatVnd(p.previousProfit)
              }
            />
            {canWrite && (
              <Fold label="Nhập số liệu tháng">
                <Field
                  label="Doanh thu"
                  value={revenue}
                  onChangeText={setRevenue}
                  keyboardType="numeric"
                  placeholder={String(p.revenue ?? 0)}
                />
                <Field
                  label="Giá vốn"
                  value={cogs}
                  onChangeText={setCogs}
                  keyboardType="numeric"
                  placeholder={String(p.cogs ?? 0)}
                />
                <Field
                  label="Chi phí cửa hàng"
                  value={expenses}
                  onChangeText={setExpenses}
                  keyboardType="numeric"
                  placeholder={String(p.expenses ?? 0)}
                />
                <ErrorNote text={error} />
                <Btn disabled={busy} onPress={() => void save()}>
                  Lưu số liệu tháng
                </Btn>
              </Fold>
            )}
            <AiNote />
          </Card>
          <FinanceOffers version={p} />
        </>
      )}
    </Page>
  );
}
