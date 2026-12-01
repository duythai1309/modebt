import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  Page,
  Title,
  Card,
  T,
  Field,
  Btn,
  ErrorNote,
} from "../../components/ui";
import { useLedger } from "../../lib/state";
import { api } from "../../lib/client";
import { addDays, today, vndInput, formatVnd } from "../../lib/format";
import { validDate } from "../../lib/calendar";
export default function PromiseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, canWrite, refresh, notify } = useLedger();
  const c = data?.customers.find((c) => c.id === id);
  const [amount, setAmount] = useState(() => String(c?.balance ?? ""));
  const [date, setDate] = useState(() => addDays(3));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Page>
      <Title title="Hẹn thanh toán" />
      <Card>
        <T weight="bold">{c?.name ?? "Chưa tìm thấy khách"}</T>
        <T>
          Chưa thu: {formatVnd(c?.balance ?? 0)}. Chỉ ghi lời hẹn sau khi đã
          thống nhất với khách.
        </T>
        <Field
          label="Số tiền hẹn (đồng)"
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
        />
        <Field
          label="Ngày hẹn (YYYY-MM-DD)"
          value={date}
          onChangeText={setDate}
          maxLength={10}
        />
        <ErrorNote text={error} />
        <Btn
          disabled={busy || !canWrite || !c}
          onPress={async () => {
            if (!c || busy || !canWrite) return;
            setError("");
            setBusy(true);
            try {
              const value = vndInput(amount);
              if (
                !Number.isSafeInteger(value) ||
                value <= 0 ||
                value > c.balance
              )
                throw new Error(
                  "Số tiền hẹn cần lớn hơn 0 và không vượt số dư hiện tại.",
                );
              if (!validDate(date) || date < today())
                throw new Error("Chọn ngày hẹn hợp lệ từ hôm nay trở đi.");
              await api.createPromise({
                customerId: c.id,
                amount: value,
                dueDate: date,
              });
              await refresh();
              notify("Đã ghi lời hẹn thanh toán.");
              router.replace("/");
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Chưa ghi được lời hẹn.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Đang ghi lời hẹn…" : "Ghi lời hẹn"}
        </Btn>
        <Btn tone="outline" disabled={busy} onPress={() => router.back()}>
          Để sau
        </Btn>
      </Card>
    </Page>
  );
}
