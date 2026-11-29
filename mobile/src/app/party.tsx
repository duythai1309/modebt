import { useState, useEffect } from "react";
import { useLocalSearchParams, router } from "expo-router";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  H,
  ErrorNote,
  C,
} from "../../components/ui";
import { useLedger, emptyDraft } from "../../lib/state";
import { api } from "../../lib/client";
import { formatVnd, day, labels } from "../../lib/format";
import type { Entry, EntryKind } from "../../shared/contracts";
export default function Party() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, setDraft, canWrite } = useLedger();
  const c = [...(data?.customers ?? []), ...(data?.suppliers ?? [])].find(
    (c) => c.id === id,
  );
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api
      .getCustomer(id)
      .then((r) => {
        if (live) setEntries(r.entries);
      })
      .catch((e) => {
        if (live)
          setError(e instanceof Error ? e.message : "Chưa tải được sổ.");
      });
    return () => {
      live = false;
    };
  }, [id]);
  function record(kind: EntryKind) {
    if (!c) return;
    setDraft({ ...emptyDraft(), kind, customerId: c.id, customerName: c.name });
    router.push("/manual");
  }
  return (
    <Page>
      <Title
        title={c?.name ?? "Sổ đối tác"}
        kicker={c?.role === "supplier" ? "Nhà cung cấp" : "Khách hàng"}
      />
      <ErrorNote text={error} />
      {c && (
        <Card>
          <T>{c.role === "supplier" ? "Cần trả" : "Chưa thu"}</T>
          <T
            weight="heavy"
            style={{
              fontSize: 36,
              lineHeight: 44,
              color: c.role === "supplier" ? C.payable : C.receivable,
            }}
          >
            {formatVnd(c.balance)}
          </T>
          {canWrite &&
            (c.role === "supplier" ? (
              <>
                <Btn onPress={() => record("payout")}>Ghi đã trả</Btn>
                <Btn tone="outline" onPress={() => record("purchase")}>
                  Nhập hàng chịu
                </Btn>
                {data?.reports.payableSchedule
                  .filter((d) => d.supplierId === id)
                  .map((d) => (
                    <T key={d.dueDate} style={{ color: C.payable }}>
                      Hạn {day(d.dueDate)} · {formatVnd(d.amount)}
                    </T>
                  ))}
              </>
            ) : (
              <>
                <Btn onPress={() => record("payment")}>Nhận tiền</Btn>
                <Btn tone="outline" onPress={() => record("credit")}>
                  Khách mua chịu
                </Btn>
                <Btn
                  tone="link"
                  onPress={() =>
                    router.push({ pathname: "/remind", params: { id } })
                  }
                >
                  Nhắc thanh toán
                </Btn>
              </>
            ))}
        </Card>
      )}
      <H>Lịch sử khoản ghi</H>
      <Card>
        {entries === null ? (
          <T>Đang tải…</T>
        ) : entries.length === 0 ? (
          <T>Chưa có giao dịch.</T>
        ) : (
          entries.map((e) => (
            <T
              key={e.id}
              style={{
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderColor: C.line,
                textDecorationLine: e.voidedAt ? "line-through" : "none",
              }}
            >
              {day(e.occurredAt)} · {labels[e.kind]}
              {e.voidedAt ? " · Đã hủy" : ""}
              {"\n"}
              {formatVnd(e.amount)}
              {e.note ? ` · ${e.note}` : ""}
            </T>
          ))
        )}
      </Card>
      <Btn
        tone="link"
        onPress={() =>
          router.replace(c?.role === "supplier" ? "/suppliers" : "/customers")
        }
      >
        Về danh sách
      </Btn>
    </Page>
  );
}
