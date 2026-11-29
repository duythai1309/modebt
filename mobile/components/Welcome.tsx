import { Nav } from "./r3";
import { useState } from "react";
import { View } from "react-native";
import { useLedger } from "../lib/state";
import { api } from "../lib/client";
import { Title, T, Card, Btn, Field, ErrorNote } from "./ui";
export function Welcome() {
  const { refresh } = useLedger();
  const [setup, setSetup] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function act(seed: boolean) {
    if (!seed && !name.trim()) {
      setError("Bạn nhập tên cửa hàng nhé.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (seed) await api.seedDemo();
      else await api.updateShop({ name: name.trim() });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa mở được sổ.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View>
      <Title title="Mở sổ cùng Modebt" kicker="Chào bạn" />
      <Card>
        <T
          weight="bold"
          style={{ fontSize: 22, lineHeight: 30, marginBottom: 12 }}
        >
          Ghi sổ nhẹ nhàng, thu trả rõ ràng.
        </T>
        <T style={{ marginBottom: 16 }}>
          Sổ riêng của cửa hàng trên thiết bị này. Bắt đầu với sổ trống hoặc xem
          thử một tiệm mẫu.
        </T>
        {setup ? (
          <>
            <Field
              label="Tên cửa hàng"
              value={name}
              onChangeText={setName}
              maxLength={60}
              placeholder="Tên tiệm của bạn"
            />
            <T>Thông tin ngân hàng có thể thêm sau trong Thông tin cửa hàng.</T>
            <Btn disabled={busy} onPress={() => void act(false)}>
              {busy ? "Đang mở sổ…" : "Mở sổ mới · Để sau phần ngân hàng"}
            </Btn>
          </>
        ) : (
          <Btn disabled={busy} onPress={() => setSetup(true)}>
            Bắt đầu sổ mới
          </Btn>
        )}
        <Btn tone="outline" disabled={busy} onPress={() => void act(true)}>
          {busy ? "Đang chuẩn bị…" : "Xem thử với dữ liệu mẫu"}
        </Btn>
        <ErrorNote text={error} />
      </Card>
      <Nav label="Vào sổ bằng mã mời" path="/join" />
    </View>
  );
}
