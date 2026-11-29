import { router } from "expo-router";
import { Page, Title, H, Card, T } from "../../components/ui";
import { Summary, PartyRow } from "../../components/cards";
import { useLedger } from "../../lib/state";
import { day, today, formatVnd } from "../../lib/format";
export default function Suppliers() {
  const { data } = useLedger();
  if (!data) return null;
  const r = data.reports;
  return (
    <Page>
      <Title title="Nhà cung cấp" kicker={`Sổ cửa hàng · ${day(today())}`} />
      <Summary
        payable
        label="Tổng cần trả"
        value={r.totalPayable}
        detail={`${formatVnd(r.dueWithin7Days)} đến hạn trong 7 ngày`}
      />
      <H>Lịch trả theo ngày</H>
      <Card>
        {r.payableSchedule.map((d, i) => (
          <PartyRow
            key={`${d.supplierId}-${d.dueDate}`}
            name={d.supplierName}
            note={`${day(d.dueDate)} · Kỳ trả`}
            value={d.amount}
            payable
            onPress={() =>
              router.push({
                pathname: "/party",
                params: { id: d.supplierId, role: "supplier" },
              })
            }
          />
        ))}
        {data.suppliers
          .filter((s) => s.balance <= 0)
          .map((c) => (
            <PartyRow
              key={c.id}
              name={c.name}
              note="Đã trả đủ"
              value={0}
              payable
              onPress={() =>
                router.push({
                  pathname: "/party",
                  params: { id: c.id, role: "supplier" },
                })
              }
            />
          ))}
        {!data.suppliers.length && (
          <T>Chưa có nhà cung cấp. Thêm khi nhập hàng chịu.</T>
        )}
      </Card>
    </Page>
  );
}
