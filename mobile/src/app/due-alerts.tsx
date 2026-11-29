import { useCallback, useState } from "react";
import { Page, Title, Card, T, Btn, ErrorNote } from "../../components/ui";
import { Hero, Row, useResource } from "../../components/r3";
import { useLedger } from "../../lib/state";
import { alertsEnabled, syncDueAlerts } from "../../lib/notifications";
import { dueWeeks } from "../../lib/notification-plan";
import { formatVnd, day, addDays } from "../../lib/format";
export default function DueAlerts() {
  const { data } = useLedger();
  const pref = useResource(
    useCallback(() => alertsEnabled(data?.shop.id ?? ""), [data]),
  );
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!data) return null;
  const schedule = data.reports.payableSchedule;
  async function toggle() {
    if (!data) return;
    setBusy(true);
    setError("");
    try {
      const next = !(enabled ?? pref.value ?? false);
      const count = await syncDueAlerts(
        data.shop.id,
        data.me.role,
        schedule,
        next,
      );
      setEnabled(next);
      if (next && count === 0)
        setError(
          "Chưa có hạn trả đủ xa để đặt nhắc trước một ngày. Lịch mới sẽ được cập nhật khi mở sổ.",
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa đặt được nhắc.");
    } finally {
      setBusy(false);
    }
  }
  const active = enabled ?? pref.value ?? false;
  return (
    <Page>
      <Title title="Lịch trả nhà cung cấp" />
      <Hero
        label="Thông báo cục bộ · Modebt"
        value={
          schedule[0]
            ? `Chuẩn bị ${formatVnd(schedule[0].amount)} cho ${schedule[0].supplierName}`
            : "Chưa có kỳ trả tiền hàng"
        }
      />
      <Card>
        <T weight="bold" style={{ fontSize: 20 }}>
          Chỉ nhắc chủ tiệm
        </T>
        <T style={{ marginVertical: 10 }}>
          Cho phép thông báo để Modebt nhắc lúc 08:00 giờ Việt Nam, một ngày
          trước hạn. Không gửi tin cho nhà cung cấp.
        </T>
        {data.me.role === "owner" ? (
          <Btn disabled={busy} onPress={() => void toggle()}>
            {active ? "Tắt nhắc trước hạn" : "Bật nhắc trước hạn"}
          </Btn>
        ) : (
          <T>Chỉ chủ tiệm được bật nhắc trên máy này.</T>
        )}
        <ErrorNote text={error} />
        {dueWeeks(schedule).map(([week, ds]) => (
          <Card key={week} style={{ marginTop: 14 }}>
            <T weight="bold">
              Tuần {day(week)} –{" "}
              {day(addDays(6, new Date(week + "T05:00:00Z")))}
            </T>
            {ds.map((d) => (
              <Row
                key={`${d.supplierId}-${d.dueDate}`}
                name={`${day(d.dueDate)} · ${d.supplierName}`}
                value={formatVnd(d.amount)}
              />
            ))}
          </Card>
        ))}
        {data.suppliers
          .filter((c) => c.balance <= 0)
          .map((c) => (
            <Row key={c.id} name={c.name} value="Đã trả đủ" />
          ))}
      </Card>
    </Page>
  );
}
