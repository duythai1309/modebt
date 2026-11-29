import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  Field,
  ErrorNote,
} from "../../components/ui";
import { api, MOCK } from "../../lib/client";
import { useLedger } from "../../lib/state";
export default function Join() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { refresh, notify } = useLedger();
  async function join() {
    if (!/^\d{6}$/.test(code)) {
      setError("Mã mời gồm đúng 6 chữ số.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.joinShop({ code });
      await refresh();
      notify("Đã vào sổ dùng chung.");
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa vào được sổ.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title="Vào sổ dùng chung" />
      <Card>
        <T>
          Nhập mã từ máy chủ tiệm để vào cùng sổ trên máy mới. Mã dùng một lần
          và có hạn 24 giờ. Sổ hiện tại phải chưa có dữ liệu.
        </T>
        <Field
          label="Mã mời 6 chữ số"
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
        />
        {MOCK && <T>Mã mẫu: 246810 (xem và ghi), 135790 (chỉ xem).</T>}
        <ErrorNote text={error} />
        <Btn disabled={busy} onPress={() => void join()}>
          Vào sổ
        </Btn>
      </Card>
    </Page>
  );
}
