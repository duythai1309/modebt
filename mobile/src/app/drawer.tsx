import { FinanceOffers } from "../../components/FinanceOfferCard";
import { useCallback, useState } from "react";
import { View } from "react-native";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  Field,
  ErrorNote,
  H,
} from "../../components/ui";
import {
  Hero,
  Row,
  Fold,
  useResource,
  ResourceState,
  Nav,
} from "../../components/r3";
import { useLedger } from "../../lib/state";
import { api } from "../../lib/client";
import { vndInput, formatVnd } from "../../lib/format";
export default function Drawer() {
  const { data, canWrite, notify } = useLedger();
  const load = useResource(
    useCallback(() => api.getCash(), []),
    data,
  );
  const [cash, setCash] = useState("");
  const [bank, setBank] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const c = load.value;
  async function save() {
    setBusy(true);
    setError("");
    try {
      if (!cash.trim() || !bank.trim())
        throw new Error(
          "Điền tiền mặt và số tiền trong tài khoản (có thể là 0).",
        );
      await api.updateCash({ cash: vndInput(cash), bank: vndInput(bank) });
      load.reload();
      notify("Đã cập nhật tiền đang có.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title="Ngăn kéo ảo" />
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      {c && (
        <>
          <Hero
            label="Tiền đang có"
            value={c.updatedAt ? formatVnd(c.total) : "Chưa nhập tiền đang có"}
          />
          <Card>
            <T weight="bold" style={{ fontSize: 20 }}>
              Tiền ở đâu?
            </T>
            <Row name="Tiền mặt" value={formatVnd(c.cash)} />
            <Row name="Tài khoản nhận tiền" value={formatVnd(c.bank)} />
            {canWrite && (
              <Fold label="Nhập nhanh">
                <Field
                  label="Tiền mặt"
                  value={cash}
                  onChangeText={setCash}
                  keyboardType="numeric"
                  placeholder={String(c.cash)}
                />
                <Field
                  label="Trong tài khoản"
                  value={bank}
                  onChangeText={setBank}
                  keyboardType="numeric"
                  placeholder={String(c.bank)}
                />
                <Fold label="Đếm tiền theo mệnh giá">
                  {[
                    500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000,
                    1000,
                  ].map((d) => (
                    <Field
                      key={d}
                      label={`Số tờ ${formatVnd(d)}`}
                      value={notes[d] ?? ""}
                      keyboardType="number-pad"
                      onChangeText={(v) =>
                        setNotes((p) => ({
                          ...p,
                          [d]: v.replace(/\D/g, "").slice(0, 5),
                        }))
                      }
                    />
                  ))}
                  <Btn
                    tone="outline"
                    onPress={() =>
                      setCash(
                        String(
                          Object.entries(notes).reduce(
                            (s, [v, n]) => s + Number(v) * Number(n),
                            0,
                          ),
                        ),
                      )
                    }
                  >
                    Dùng tổng tiền đếm được
                  </Btn>
                </Fold>
                <ErrorNote text={error} />
                <Btn disabled={busy} onPress={() => void save()}>
                  Lưu tiền đang có
                </Btn>
              </Fold>
            )}
          </Card>
          <H>Ba phần trong ngăn kéo</H>
          <Card>
            <View
              accessibilityLabel="Ba phần trong ngăn kéo"
              style={{
                flexDirection: "row",
                height: 14,
                borderRadius: 8,
                overflow: "hidden",
              }}
            >
              {[
                { n: c.reserveForSuppliers, c: "#93370D" },
                { n: c.capital, c: "#24756C" },
                { n: c.profitEstimate, c: "#A50064" },
              ].map((d, i) => (
                <View
                  key={i}
                  style={{ flex: Math.max(d.n, 0), backgroundColor: d.c }}
                />
              ))}
            </View>
            <Row
              name="Dành trả nhà cung cấp"
              value={formatVnd(c.reserveForSuppliers)}
            />
            <Row name="Vốn quay vòng" value={formatVnd(c.capital)} />
            <Row name="Lời tạm tính" value={formatVnd(c.profitEstimate)} />
            <T style={{ marginTop: 12 }}>
              {c.sentence} Trong đó {formatVnd(c.dueWithin7Days)} đến hạn trong
              7 ngày.
            </T>
            {c.shortfall > 0 && (
              <T style={{ color: "#B42318" }}>
                Còn thiếu {formatVnd(c.shortfall)} để trả đủ nhà cung cấp.
              </T>
            )}
          </Card>
          <Nav label="Lời lỗ tháng" path="/profit" />
          <Nav label="Hỏi AI" path="/ask" />
          <FinanceOffers version={c} />
        </>
      )}
    </Page>
  );
}
