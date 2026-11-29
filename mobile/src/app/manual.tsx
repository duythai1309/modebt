import { View } from "react-native";
import type { ReactNode } from "react";
import { useState, useEffect } from "react";
import { router } from "expo-router";
import { Page, Title, Card, Btn, T, ErrorNote } from "../../components/ui";
import { DraftFields } from "../../components/DraftFields";
import { useLedger } from "../../lib/state";
import { labels, amount, day, today } from "../../lib/format";
import type { EntryKind } from "../../shared/contracts";
export default function Manual() {
  const { draft, setDraft } = useLedger();
  const [error, setError] = useState("");
  useEffect(() => {
    setDraft((p) => ({
      ...p,
      source: "manual",
      transcript: "",
      warnings: [],
      confidence: 1,
    }));
  }, [setDraft]);
  function review() {
    if (!draft.customerId && !draft.customerName.trim()) {
      setError("Bạn chọn khách hoặc nhập tên đối tác mới nhé.");
      return;
    }
    if (amount(draft.amountText) <= 0) {
      setError("Số tiền phải lớn hơn 0 và tối đa 10 tỷ đồng.");
      return;
    }
    setError("");
    router.push("/review");
  }
  return (
    <Page>
      <Title title="Nhập bằng tay" kicker={`Sổ cửa hàng · ${day(today())}`} />
      <Card>
        {(Object.entries(labels) as [EntryKind, string][]).map(
          ([kind, label]) => (
            <CardSection
              key={kind}
              label={label}
              open={draft.kind === kind}
              onPress={() => {
                setDraft((p) => ({
                  ...p,
                  kind,
                  customerId: "",
                  customerName: "",
                }));
                setError("");
              }}
            >
              {draft.kind === kind && (
                <>
                  <DraftFields withKind={false} withNote />
                  <ErrorNote text={error} />
                  <Btn onPress={review}>Kiểm tra khoản ghi</Btn>
                  <T style={{ marginTop: 8, color: "#665A62" }}>
                    Đối chiếu đối tác, số tiền và ghi chú trước khi lưu.
                  </T>
                </>
              )}
            </CardSection>
          ),
        )}
      </Card>
    </Page>
  );
}

function CardSection({
  label,
  open,
  onPress,
  children,
}: {
  label: string;
  open: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderColor: "#E5D8DF",
        paddingBottom: 8,
        marginBottom: 2,
      }}
    >
      <Btn tone="link" onPress={onPress}>
        {open ? "▾" : "▸"} {label}
      </Btn>
      {children}
    </View>
  );
}
