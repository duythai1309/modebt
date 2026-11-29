import { useCallback } from "react";
import { router } from "expo-router";
import { Page, Title, Card, T, Btn, H } from "../../components/ui";
import {
  Hero,
  Row,
  AiNote,
  Fold,
  useResource,
  ResourceState,
} from "../../components/r3";
import { useLedger } from "../../lib/state";
import { api } from "../../lib/client";
import { formatVnd, day } from "../../lib/format";
export default function Weekly() {
  const { data } = useLedger();
  const load = useResource(
    useCallback(() => api.getWeekly(), []),
    data,
  );
  const w = load.value;
  return (
    <Page>
      <Title title="Tóm tắt tuần" />
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      {w && (
        <>
          <Hero
            label={`Tuần ${day(w.weekStart)} – ${day(w.weekEnd)}`}
            value={`${formatVnd(w.collectFirst.reduce((s, c) => s + c.balance, 0))} nên thu trước`}
          />
          <Card>
            <T weight="bold" style={{ fontSize: 20 }}>
              Khách cần liên hệ
            </T>
            {w.collectFirst.map((c) => (
              <Row key={c.id} name={c.name} value={formatVnd(c.balance)} />
            ))}
            <Row name="Đã nhận trong tuần" value={formatVnd(w.collected)} />
            <Row name="Mua chịu mới" value={formatVnd(w.newCredit)} />
            <Row
              name="Đã trả nhà cung cấp"
              value={formatVnd(w.paidSuppliers)}
            />
          </Card>
          <H>Khoản sắp đến hạn</H>
          <Card>
            {w.dueSoon.map((d) => (
              <Row
                key={`${d.supplierId}-${d.dueDate}`}
                name={`${day(d.dueDate)} · ${d.supplierName}`}
                value={formatVnd(d.amount)}
              />
            ))}
            {!w.dueSoon.length && <T>Chưa có kỳ trả trong 7 ngày.</T>}
          </Card>
          <H>{w.attention.length} khoản cần kiểm tra</H>
          <Card>
            <AiNote />
            <Fold label="Kiểm tra từng khoản">
              {w.attention.map((a, i) => (
                <Card key={i} style={{ marginBottom: 10 }}>
                  <T weight="bold">{a.name}</T>
                  <T>{a.text}</T>
                  <Btn
                    tone="link"
                    onPress={() =>
                      router.push({
                        pathname: "/party",
                        params: { id: a.customerId },
                      })
                    }
                  >
                    Mở khoản trong sổ
                  </Btn>
                </Card>
              ))}
              {!w.attention.length && <T>Chưa có gợi ý cần kiểm tra.</T>}
            </Fold>
            <Btn tone="link" onPress={() => router.replace("/")}>
              Để sau
            </Btn>
          </Card>
        </>
      )}
    </Page>
  );
}
