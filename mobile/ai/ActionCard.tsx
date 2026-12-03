import { useState } from "react";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import {
  AlertTriangle,
  BellRing,
  CalendarCheck,
  BookOpenCheck,
  Check,
  NotebookPen,
  Undo2,
  UserPlus,
  Wallet,
  X,
} from "lucide-react-native";
import { T, font } from "../components/ui";
import type { ProposedAction } from "../shared/contracts";
import type { ActionState } from "../lib/agent-state";
import { A, dateChoices, shortDate, vnd } from "./theme";

const ICON = {
  entry: NotebookPen,
  promise: CalendarCheck,
  reminder: BellRing,
  party: UserPlus,
  cash: Wallet,
  void: Undo2,
  import: BookOpenCheck,
};

/**
 * A write the AI proposes. Nothing is saved until the person confirms; amount,
 * date, recipient and reminder text can be corrected right on the card.
 */
export function ActionCard({
  action,
  state,
  onEdit,
  onConfirm,
  onCancel,
  onUndo,
}: {
  action: ProposedAction;
  state: ActionState;
  onEdit: (patch: ActionState["edits"]) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onUndo: () => void;
}) {
  const Icon = ICON[action.kind];
  const title = actionTitle(action);
  // The amount and the action itself already have their own controls.
  const lines = action.lines.filter((l) => !HIDDEN_LINES.has(l.label));
  const e = state.edits;
  const baseAmount = action.entry?.amount ?? action.promise?.amount ?? null;
  const amount = e.amount ?? baseAmount;
  const dueBase = action.entry
    ? action.entry.dueDate
    : action.promise
      ? action.promise.dueDate
      : undefined;
  const due = e.dueDate !== undefined ? e.dueDate : dueBase;
  const showDue =
    action.kind === "promise" ||
    (action.kind === "entry" &&
      (action.entry?.kind === "credit" || action.entry?.kind === "purchase"));
  const needsParty =
    action.candidates.length > 0 && !e.partyId && !e.createParty;
  // "Chọn đúng đối tác" hints are done once a party (or "tạo mới") is picked.
  const warnings =
    e.partyId || e.createParty
      ? action.warnings.filter((w) => !/chọn/iu.test(w))
      : action.warnings;
  const [editingAmount, setEditingAmount] = useState(false);
  const unavailable = ["expired", "unavailable"].includes(state.status);
  const locked =
    !!action.draft || (state.status !== "pending" && state.status !== "error");
  // Màu theo ý nghĩa: tiền vào (khách trả) xanh lá, tiền ra (trả NCC) xanh dương.
  const kind = action.entry?.kind;
  const amountColor =
    kind === "payment" ? A.in : kind === "payout" ? A.out : A.ink;

  if (state.status === "done" || state.status === "cancelled") {
    const done = state.status === "done";
    return (
      <View
        testID={`action-${action.id}`}
        style={{
          borderRadius: 18,
          borderWidth: 1,
          borderColor: done ? "#CDE9D6" : A.line,
          backgroundColor: done ? "#F4FAF6" : A.surface,
          padding: 14,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: done ? A.in : "#D9CFD5",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {done ? (
              <Check size={16} color="white" />
            ) : (
              <X size={16} color="white" />
            )}
          </View>
          <T
            weight="bold"
            style={{ flex: 1, color: done ? "#0F5A2B" : A.muted }}
          >
            {done
              ? (state.result?.summary ?? "Đã ghi vào sổ")
              : `Đã huỷ: ${title}`}
          </T>
        </View>
        {done && state.result?.undo && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hoàn tác"
            onPress={onUndo}
            style={({ pressed }) => [
              smallBtn,
              { alignSelf: "flex-start" },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Undo2 size={16} color={A.brand} />
            <T weight="bold" style={{ color: A.brand, fontSize: 15 }}>
              Hoàn tác
            </T>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View
      testID={`action-${action.id}`}
      style={{
        borderRadius: 20,
        borderWidth: 1,
        borderColor: A.line,
        backgroundColor: A.surface,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 14,
          gap: 4,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon size={16} color={A.muted} />
          <T weight="semi" style={{ color: A.muted, fontSize: 13 }}>
            Chờ bạn xác nhận
          </T>
        </View>
        <T weight="bold" style={{ fontSize: 17, lineHeight: 24 }}>
          {title}
        </T>
      </View>
      <View style={{ padding: 16, paddingTop: 12, gap: 12 }}>
        {(action.candidates.length > 0 ||
          (action.entry && !action.entry.partyId)) && (
          <View style={{ gap: 6 }}>
            <T weight="semi" style={{ fontSize: 14, color: A.muted }}>
              {needsParty ? "Bạn muốn ghi cho ai?" : "Ghi cho"}
            </T>
            {action.candidates.map((c) => {
              const on = e.partyId === c.partyId;
              return (
                <Pressable
                  key={c.partyId}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: locked }}
                  aria-checked={on}
                  accessibilityLabel={`${c.name}, ${c.role === "supplier" ? "nhà cung cấp" : "khách"}, số dư ${vnd(c.balance)}`}
                  disabled={locked}
                  onPress={() =>
                    onEdit({ ...e, partyId: c.partyId, createParty: false })
                  }
                  style={[choiceRow, on && choiceOn]}
                >
                  <View style={[radio, on && { borderColor: A.brand }]}>
                    {on && <View style={radioDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T weight="bold" style={{ fontSize: 15 }}>
                      {c.name}
                    </T>
                    <T style={{ fontSize: 13, color: A.muted }}>
                      {c.role === "supplier"
                        ? "Nhà cung cấp · cần trả"
                        : "Khách · chưa thu"}{" "}
                      {vnd(c.balance)}
                    </T>
                  </View>
                </Pressable>
              );
            })}
            {(action.kind === "entry" || action.kind === "party") && (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{
                  checked: !!e.createParty,
                  disabled: locked,
                }}
                aria-checked={!!e.createParty}
                accessibilityLabel={`Tạo mới ${action.entry?.partyName ?? action.party?.name ?? ""}`}
                disabled={locked}
                onPress={() =>
                  onEdit({ ...e, partyId: null, createParty: true })
                }
                style={[choiceRow, e.createParty && choiceOn]}
              >
                <View
                  style={[radio, e.createParty && { borderColor: A.brand }]}
                >
                  {e.createParty && <View style={radioDot} />}
                </View>
                <T
                  weight="bold"
                  style={{ flex: 1, fontSize: 15, color: A.brand }}
                >
                  + Tạo mới “{action.entry?.partyName ?? action.party?.name}”
                </T>
              </Pressable>
            )}
          </View>
        )}

        {lines.length > 0 && (
          <View
            style={{ borderRadius: 12, borderWidth: 1, borderColor: A.line }}
          >
            {lines.map((l, i) => (
              <View
                key={l.label + i}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: "#F1E9EE",
                }}
              >
                <T style={{ fontSize: 14, color: A.muted }}>{l.label}</T>
                <T
                  weight="semi"
                  style={{ fontSize: 14, flexShrink: 1, textAlign: "right" }}
                >
                  {l.value}
                </T>
              </View>
            ))}
          </View>
        )}

        {amount !== null && (
          <View style={{ gap: 6 }}>
            <T weight="semi" style={{ fontSize: 14, color: A.muted }}>
              Số tiền
            </T>
            {editingAmount ? (
              <TextInput
                autoFocus
                accessibilityLabel="Số tiền (đồng)"
                keyboardType="number-pad"
                defaultValue={String(amount)}
                onChangeText={(t) => {
                  const n = Number(t.replace(/\D/g, ""));
                  onEdit({ ...e, amount: n > 0 ? n : undefined });
                }}
                onBlur={() => setEditingAmount(false)}
                style={{
                  minHeight: 52,
                  borderRadius: 14,
                  borderWidth: 1.5,
                  borderColor: A.brand,
                  paddingHorizontal: 14,
                  fontFamily: font.bold,
                  fontSize: 24,
                  color: A.ink,
                }}
              />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Số tiền ${vnd(amount)}, chạm để sửa`}
                disabled={locked}
                onPress={() => setEditingAmount(true)}
                style={{
                  minHeight: 52,
                  borderRadius: 14,
                  backgroundColor: A.bg,
                  paddingHorizontal: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <T
                  weight="bold"
                  style={{ fontSize: 24, lineHeight: 32, color: amountColor }}
                >
                  {vnd(amount)}
                </T>
                {!locked && (
                  <T weight="bold" style={{ color: A.brand, fontSize: 14 }}>
                    Sửa
                  </T>
                )}
              </Pressable>
            )}
          </View>
        )}

        {showDue && (
          <View style={{ gap: 6 }}>
            <T weight="semi" style={{ fontSize: 14, color: A.muted }}>
              {action.kind === "promise" ? "Ngày hẹn trả" : "Hẹn trả / hạn trả"}
              {due ? ` · ${shortDate(due)}` : " · chưa hẹn"}
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {action.kind === "entry" && (
                <DateChip
                  label="Không hẹn"
                  on={!due}
                  disabled={locked}
                  onPress={() => onEdit({ ...e, dueDate: null })}
                />
              )}
              {dateChoices().map((c) => (
                <DateChip
                  key={c.label}
                  label={c.label}
                  on={due === c.value}
                  disabled={locked}
                  onPress={() => onEdit({ ...e, dueDate: c.value })}
                />
              ))}
            </View>
          </View>
        )}

        {action.reminder && (
          <View style={{ gap: 6 }}>
            <T weight="semi" style={{ fontSize: 14, color: A.muted }}>
              Lời nhắc sẽ gửi (sửa được)
            </T>
            <TextInput
              accessibilityLabel="Lời nhắc"
              multiline
              editable={!locked}
              defaultValue={action.reminder.message}
              onChangeText={(t) => onEdit({ ...e, message: t })}
              style={{
                minHeight: 110,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: A.line,
                padding: 12,
                fontFamily: font.regular,
                fontSize: 15,
                lineHeight: 22,
                color: A.ink,
                textAlignVertical: "top",
              }}
            />
          </View>
        )}

        {warnings.length > 0 && (
          <View
            style={{
              backgroundColor: A.warnSoft,
              borderRadius: 12,
              padding: 10,
              gap: 4,
            }}
          >
            {warnings.map((w) => (
              <View key={w} style={{ flexDirection: "row", gap: 6 }}>
                <AlertTriangle
                  size={16}
                  color={A.warn}
                  style={{ marginTop: 3 }}
                />
                <T
                  style={{
                    flex: 1,
                    fontSize: 14,
                    lineHeight: 20,
                    color: A.warn,
                  }}
                >
                  {w}
                </T>
              </View>
            ))}
          </View>
        )}

        {state.status === "error" && (
          <T style={{ color: A.danger, fontSize: 14 }}>
            {state.error ?? "Chưa ghi được. Thử lại nhé."}
          </T>
        )}

        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Huỷ"
            disabled={state.status === "confirming"}
            onPress={onCancel}
            style={({ pressed }) => [
              {
                minHeight: 50,
                paddingHorizontal: 20,
                borderRadius: 25,
                borderWidth: 1,
                borderColor: A.line,
                alignItems: "center",
                justifyContent: "center",
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <T weight="semi" style={{ color: A.ink, fontSize: 16 }}>
              Huỷ
            </T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              unavailable
                ? state.status === "expired"
                  ? "Hết hạn"
                  : "Chưa đối chiếu được"
                : action.draft
                  ? "Đợi kiểm tra xong"
                  : action.kind === "reminder"
                    ? "Xác nhận và gửi"
                    : "Xác nhận"
            }
            disabled={
              unavailable ||
              action.draft ||
              needsParty ||
              state.status === "confirming" ||
              amount === 0
            }
            onPress={onConfirm}
            style={({ pressed }) => [
              {
                flex: 1,
                minHeight: 50,
                borderRadius: 25,
                backgroundColor: needsParty ? "#D9C6D1" : A.brand,
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                justifyContent: "center",
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            {state.status === "confirming" ? (
              <ActivityIndicator color="white" />
            ) : (
              <Check size={18} color="white" />
            )}
            <T weight="bold" style={{ color: "white", fontSize: 16 }}>
              {unavailable
                ? state.status === "expired"
                  ? "Hết hạn"
                  : "Chưa đối chiếu được"
                : action.draft
                  ? "Đợi kiểm tra xong"
                  : state.status === "confirming"
                    ? "Đang ghi…"
                    : needsParty
                      ? "Chọn người trước"
                      : action.kind === "reminder"
                        ? "Xác nhận & gửi"
                        : "Xác nhận"}
            </T>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const HIDDEN_LINES = new Set(["Thao tác", "Số tiền"]);

/** Plain-language title from the structured payload, so it never reads like a log line. */
function actionTitle(a: ProposedAction): string {
  if (a.entry) {
    const who = a.entry.partyName;
    const amt = vnd(a.entry.amount);
    switch (a.entry.kind) {
      case "credit":
        return `Ghi ${who} mua chịu ${amt}`;
      case "payment":
        return `Ghi ${who} trả ${amt}`;
      case "purchase":
        return `Ghi nhập hàng ${who} ${amt}`;
      case "payout":
        return `Ghi đã trả ${who} ${amt}`;
    }
  }
  if (a.import) return `Ghi ${a.import.lines.length} dòng từ trang sổ`;
  if (a.reminder) return `Nhắc ${a.reminder.customerName} thanh toán`;
  if (a.party)
    return `Thêm ${a.party.role === "supplier" ? "nhà cung cấp" : "khách"} ${a.party.name}`;
  return a.title;
}

function DateChip({
  label,
  on,
  disabled,
  onPress,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled }}
      aria-selected={on}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: on ? A.brand : A.line,
        backgroundColor: on ? A.brand : "white",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <T weight="bold" style={{ fontSize: 14, color: on ? "white" : A.ink }}>
        {label}
      </T>
    </Pressable>
  );
}

const smallBtn = {
  minHeight: 44,
  paddingHorizontal: 14,
  borderRadius: 22,
  borderWidth: 1,
  borderColor: A.line,
  backgroundColor: A.surface,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 6,
};
const choiceRow = {
  minHeight: 56,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 10,
  paddingHorizontal: 12,
  paddingVertical: 8,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: A.line,
};
const choiceOn = { borderColor: A.brand, backgroundColor: A.tint };
const radio = {
  width: 22,
  height: 22,
  borderRadius: 11,
  borderWidth: 2,
  borderColor: "#C9B8C2",
  alignItems: "center" as const,
  justifyContent: "center" as const,
};
const radioDot = {
  width: 10,
  height: 10,
  borderRadius: 5,
  backgroundColor: A.brand,
};
