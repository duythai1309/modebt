import { useState, useCallback } from "react";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  Choice,
  ErrorNote,
  Field,
} from "../../components/ui";
import {
  Hero,
  AiNote,
  Fold,
  useResource,
  ResourceState,
} from "../../components/r3";
import { api, MOCK } from "../../lib/client";
import { useLedger } from "../../lib/state";
import { formatVnd, amount } from "../../lib/format";
import type { IncomingPayment, CustomerSummary } from "../../shared/contracts";
export default function Incoming() {
  const { data, canWrite, refresh, notify } = useLedger();
  const load = useResource(
    useCallback(() => api.getIncoming(), []),
    data,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [value, setValue] = useState("330000");
  const [memo, setMemo] = useState("GOC PHO TT");
  async function simulate() {
    setBusy(true);
    setError("");
    try {
      await api.simulateIncoming({ amount: amount(value), memo });
      load.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa tạo được khoản mẫu.");
    } finally {
      setBusy(false);
    }
  }
  async function confirm(row: IncomingPayment, id: string | null) {
    setBusy(true);
    setError("");
    try {
      const result = await api.confirmIncoming(row.id, { customerId: id });
      await refresh();
      load.reload();
      notify(
        result.entry
          ? "Đã xác nhận gạch sổ."
          : "Đã đánh dấu không phải tiền khách.",
        result.entry ?? undefined,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa đối chiếu được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title="Đối chiếu tiền về" />
      <T style={{ marginBottom: 12 }}>
        Dữ liệu mô phỏng, chưa kết nối tài khoản ngân hàng.
      </T>
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      <ErrorNote text={error} />
      {load.value?.map((row) => (
        <IncomingCard
          key={row.id}
          row={row}
          busy={busy}
          canWrite={canWrite}
          customers={data?.customers ?? []}
          confirm={(id) => void confirm(row, id)}
        />
      ))}
      {load.value?.length === 0 && (
        <Card>
          <T>Không có khoản tiền về chờ gạch sổ.</T>
        </Card>
      )}
      {canWrite && (MOCK || data?.shop.name === "Tạp hóa Phú Lộc") && (
        <Fold label="Giả lập tiền về">
          <Field
            label="Số tiền về"
            value={value}
            onChangeText={setValue}
            keyboardType="numeric"
          />
          <Field
            label="Nội dung chuyển khoản"
            value={memo}
            onChangeText={setMemo}
            maxLength={120}
          />
          <Btn disabled={busy} onPress={() => void simulate()}>
            Tạo khoản tiền về mẫu
          </Btn>
        </Fold>
      )}
    </Page>
  );
}

function IncomingCard({
  row,
  canWrite,
  busy,
  customers,
  confirm,
}: {
  row: IncomingPayment;
  canWrite: boolean;
  busy: boolean;
  customers: CustomerSummary[];
  confirm: (id: string | null) => void;
}) {
  const [choice, setChoice] = useState(
    row.confident ? (row.candidates[0]?.customerId ?? "") : "",
  );
  return (
    <Card style={{ marginBottom: 14 }}>
      {row.confident ? (
        <Hero label="Tiền về tài khoản" value={formatVnd(row.amount)} />
      ) : (
        <T weight="bold" style={{ fontSize: 22, lineHeight: 30 }}>
          {formatVnd(row.amount)} · Nội dung “{row.memo}”
        </T>
      )}
      {row.confident && (
        <T weight="bold" style={{ fontSize: 20 }}>
          {row.memo}
        </T>
      )}
      <AiNote />
      {row.confident ? (
        <T>
          {row.candidates[0]?.name} ·{" "}
          {formatVnd(row.candidates[0]?.balance ?? 0)}
          {row.amount === row.candidates[0]?.balance
            ? " · Khớp đúng số chưa thu."
            : ""}
        </T>
      ) : (
        <T>Chưa rõ người gửi. Chọn khách trước khi gạch sổ.</T>
      )}
      {canWrite && (
        <>
          <Choice
            label={`Khách nhận khoản ${formatVnd(row.amount)}`}
            value={choice}
            options={[
              { value: "", label: "Chọn khách" },
              ...customers.map((c) => ({
                value: c.id,
                label: `${c.name} · ${formatVnd(c.balance)}`,
              })),
            ]}
            onChange={setChoice}
          />
          {choice &&
          row.amount >
            (customers.find((c) => c.id === choice)?.balance ?? 0) ? (
            <T style={{ color: "#B42318" }}>
              Tiền về lớn hơn số chưa thu. Bạn kiểm tra lại.
            </T>
          ) : null}
          <Btn disabled={!choice || busy} onPress={() => confirm(choice)}>
            Xác nhận gạch sổ
          </Btn>
          <Btn tone="link" disabled={busy} onPress={() => confirm(null)}>
            Không phải tiền của khách
          </Btn>
        </>
      )}
    </Card>
  );
}
