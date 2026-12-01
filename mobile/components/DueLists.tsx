import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Card, T, Btn, C } from "./ui";
import { useResource, ResourceState } from "./r3";
import { useLedger, emptyDraft } from "../lib/state";
import { dueParties, dueLabel } from "../lib/calendar";
import { api } from "../lib/client";
import { addDays, formatVnd, today, reason } from "../lib/format";
export function DueLists() {
  const { data, canWrite, setDraft } = useLedger();
  const [tab, setTab] = useState("collect");
  const load = useResource(
    useCallback(() => api.getCalendar(today(), addDays(62)), []),
    data,
  );
  const rows = dueParties(
    tab === "collect" ? (data?.customers ?? []) : (data?.suppliers ?? []),
    [...(load.value?.overdue ?? []), ...(load.value?.events ?? [])],
  );
  return (
    <View testID="due-lists">
      <Card>
        <View
          style={{ flexDirection: "row", marginBottom: 10 }}
          accessibilityRole="tablist"
        >
          {[
            ["collect", "Cần thu"],
            ["pay", "Cần trả"],
          ].map(([v, label]) => (
            <Pressable
              key={v}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: tab === v }}
              onPress={() => setTab(v)}
              style={{
                flex: 1,
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
                borderBottomWidth: tab === v ? 3 : 1,
                borderColor: tab === v ? C.brand : C.line,
              }}
            >
              <T weight="bold" style={{ color: tab === v ? C.brand : C.muted }}>
                {label}
              </T>
            </Pressable>
          ))}
        </View>
        <ResourceState
          pending={load.pending}
          error={load.error}
          retry={load.reload}
        />
        {!load.pending &&
          !load.error &&
          rows.slice(0, 5).map(({ party: p, date }) => (
            <View
              key={p.id}
              testID={`due-party-${p.id}`}
              style={{
                gap: 8,
                paddingVertical: 14,
                borderBottomWidth: 1,
                borderColor: C.line,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Mở hồ sơ ${p.name}`}
                onPress={() =>
                  router.push({ pathname: "/party", params: { id: p.id } })
                }
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <T weight="bold">{p.name}</T>
                <T
                  weight="bold"
                  style={{ color: tab === "collect" ? "#15803D" : C.payable }}
                >
                  {formatVnd(p.balance)}
                </T>
              </Pressable>
              <T
                style={{ color: date && date < today() ? "#B42318" : C.muted }}
              >
                {dueLabel(date)}
              </T>
              {tab === "collect" && <T>{reason(p)}</T>}
              {canWrite && (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {tab === "collect" && (
                    <View style={{ flex: 1 }}>
                      <Btn
                        tone="outline"
                        onPress={() =>
                          router.push({
                            pathname: "/remind",
                            params: { id: p.id },
                          })
                        }
                      >
                        Nhắc
                      </Btn>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Btn
                      onPress={() => {
                        setDraft({
                          ...emptyDraft(),
                          customerId: p.id,
                          customerName: p.name,
                          kind: tab === "collect" ? "payment" : "payout",
                          dueDate: "",
                          amountText: String(p.balance),
                        });
                        router.push("/manual");
                      }}
                    >
                      {tab === "collect" ? "Nhận tiền" : "Đã trả"}
                    </Btn>
                  </View>
                </View>
              )}
            </View>
          ))}
        {!load.pending && rows.length === 0 && (
          <T>Chưa có khoản {tab === "collect" ? "cần thu" : "cần trả"}.</T>
        )}
        <Btn
          tone="link"
          onPress={() =>
            router.push(tab === "collect" ? "/customers" : "/suppliers")
          }
        >
          Xem tất cả
        </Btn>
      </Card>
    </View>
  );
}
