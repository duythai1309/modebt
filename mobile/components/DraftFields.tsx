import { View } from "react-native";
import { Choice, Field, T, Btn, s } from "./ui";
import { useLedger } from "../lib/state";
import { labels, addDays } from "../lib/format";
import type { EntryKind } from "../shared/contracts";
export function DraftFields({
  withKind = true,
  withNote = false,
}: {
  withKind?: boolean;
  withNote?: boolean;
}) {
  const { data, draft: d, setDraft } = useLedger();
  const supplier = d.kind === "purchase" || d.kind === "payout";
  const parties = supplier ? data?.suppliers : data?.customers;
  return (
    <>
      {withKind && (
        <Choice
          label="Loại khoản"
          value={d.kind}
          options={Object.entries(labels).map(([value, label]) => ({
            value,
            label,
          }))}
          onChange={(v) =>
            setDraft((p) => ({
              ...p,
              kind: v as EntryKind,
              customerId: "",
              customerName: "",
            }))
          }
        />
      )}
      <Choice
        label={supplier ? "Nhà cung cấp" : "Khách hàng"}
        value={d.customerId}
        options={[
          ...(parties ?? []).map((c) => ({ value: c.id, label: c.name })),
          {
            value: "",
            label: supplier ? "+ Thêm nhà cung cấp mới" : "+ Thêm khách mới",
          },
        ]}
        onChange={(v) => {
          const c = parties?.find((c) => c.id === v);
          setDraft((p) => ({
            ...p,
            customerId: v,
            customerName: c?.name ?? "",
          }));
        }}
      />
      {!d.customerId && (
        <Field
          label={supplier ? "Tên nhà cung cấp mới" : "Tên khách mới"}
          value={d.customerName}
          onChangeText={(v) => setDraft((p) => ({ ...p, customerName: v }))}
          maxLength={60}
          placeholder="Tên doanh nghiệp"
        />
      )}
      <Field
        label="Số tiền (đồng)"
        value={d.amountText}
        onChangeText={(v) => setDraft((p) => ({ ...p, amountText: v }))}
        keyboardType="numeric"
        placeholder="0"
        maxLength={18}
      />
      {d.kind === "purchase" && (
        <>
          <T weight="semi">Hạn trả</T>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            {[7, 15, 30].map((days) => (
              <View key={days} style={{ flex: 1 }}>
                <Btn
                  tone={d.dueDate === addDays(days) ? "primary" : "outline"}
                  onPress={() =>
                    setDraft((p) => ({ ...p, dueDate: addDays(days) }))
                  }
                >
                  {days} ngày
                </Btn>
              </View>
            ))}
          </View>
          <Field
            label="Ngày trả (YYYY-MM-DD)"
            value={d.dueDate}
            onChangeText={(v) => setDraft((p) => ({ ...p, dueDate: v }))}
            maxLength={10}
            placeholder="2026-12-14"
          />
        </>
      )}
      {withNote && (
        <Field
          label="Ghi chú"
          value={d.note}
          onChangeText={(v) => setDraft((p) => ({ ...p, note: v }))}
          maxLength={200}
          placeholder="Tên hàng, số hóa đơn…"
        />
      )}
    </>
  );
}
