import { router } from "expo-router";
import { Page, Title, H, Card, Btn, T } from "../../components/ui";
import { Summary, PartyRow } from "../../components/cards";
import { useLedger } from "../../lib/state";
import { day, today, reason } from "../../lib/format";
export default function Customers() {
  const { data, canWrite } = useLedger();
  if (!data) return null;
  const cs = data.customers;
  return (
    <Page>
      <Title title="Khách hàng" kicker={`Sổ cửa hàng · ${day(today())}`} />
      <Summary
        label="Tổng chưa thu"
        value={data.reports.totalOutstanding}
        detail={`${cs.length} khách trong sổ · ${cs.filter((c) => c.balance <= 0).length} khách đã thanh toán đủ`}
      />
      <H>Số dư từng khách</H>
      <Card>
        {cs.map((c) => (
          <PartyRow
            key={c.id}
            name={c.name}
            note={
              c.balance <= 0
                ? "Đã thanh toán đủ"
                : data.todayPromises.some((p) => p.customer.id === c.id)
                  ? "Hẹn hôm nay"
                  : reason(c)
            }
            value={c.balance}
            onPress={() =>
              router.push({ pathname: "/party", params: { id: c.id } })
            }
          />
        ))}
        {!cs.length && <T>Chưa có khách. Thêm khách khi ghi khoản đầu tiên.</T>}
        {canWrite && (
          <Btn
            tone="link"
            onPress={() =>
              router.push(
                cs[0]
                  ? { pathname: "/remind", params: { id: cs[0].id } }
                  : "/manual",
              )
            }
          >
            {cs.length ? "Nhắc thanh toán →" : "Ghi khoản đầu tiên"}
          </Btn>
        )}
      </Card>
    </Page>
  );
}
