import { AiNote } from "../../components/r3";
import { useState, useRef } from "react";
import { router } from "expo-router";
import { Page, Title, Card, T, Btn, ErrorNote } from "../../components/ui";
import { DraftFields } from "../../components/DraftFields";
import { useLedger, emptyDraft } from "../../lib/state";
import { api } from "../../lib/client";
import { amount, formatVnd, labels } from "../../lib/format";
import { CreateEntry } from "../../shared/contracts";
export default function Review() {
  const { draft: d, setDraft, data, refresh, notify } = useLedger();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const supplier = d.kind === "purchase" || d.kind === "payout";
  const parties = supplier ? data?.suppliers : data?.customers;
  async function createParty() {
    if (!d.customerName.trim()) return;
    setBusy(true);
    setError("");
    try {
      const c = await api.createCustomer({
        name: d.customerName.trim(),
        role: supplier ? "supplier" : "customer",
      });
      setDraft((p) => ({ ...p, customerId: c.id, customerName: c.name }));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa thêm được đối tác.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (saving.current) return;
    const p = CreateEntry.safeParse({
      customerId: d.customerId,
      kind: d.kind,
      amount: amount(d.amountText),
      items: d.items,
      note: d.note || null,
      source: d.source,
      ...(d.kind === "purchase" ? { dueDate: d.dueDate } : {}),
    });
    if (!p.success) {
      setError(
        d.kind === "purchase"
          ? "Kiểm tra lại đối tác, số tiền và ngày trả (YYYY-MM-DD)."
          : "Kiểm tra lại đối tác và số tiền.",
      );
      return;
    }
    if (!parties?.some((c) => c.id === d.customerId)) {
      setError("Chọn đúng khách hoặc nhà cung cấp cho loại khoản này.");
      return;
    }
    if (
      d.kind === "purchase" &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ||
        !Number.isFinite(Date.parse(d.dueDate)) ||
        new Date(d.dueDate).toISOString().slice(0, 10) !== d.dueDate)
    ) {
      setError("Ngày trả chưa hợp lệ. Bạn kiểm tra lại nhé.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const entry = await api.createEntry(p.data);
      await refresh();
      notify(
        `${labels[d.kind]} ${formatVnd(entry.amount)} · ${d.customerName}`,
        entry,
      );
      setDraft(emptyDraft());
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được khoản ghi.");
    } finally {
      setBusy(false);
      saving.current = false;
    }
  }
  return (
    <Page>
      <Title
        title="Kiểm tra khoản ghi"
        kicker={
          d.source === "voice"
            ? "Ghi giọng nói · Bước 2/2"
            : "Ghi bằng tay · Kiểm tra"
        }
      />
      {Boolean(d.transcript) && (
        <T
          style={{
            borderLeftWidth: 3,
            borderColor: "#DF3190",
            paddingLeft: 12,
            marginBottom: 16,
            color: "#654C5D",
          }}
        >
          “{d.transcript}”
        </T>
      )}
      {(d.confidence < 0.6 || d.warnings.length > 0) && (
        <ErrorNote
          text={
            d.warnings.join(" ") ||
            "Chưa chắc kết quả. Bạn kiểm tra các trường trước khi lưu."
          }
        />
      )}
      <Card
        style={
          d.confidence < 0.6
            ? { borderColor: "#A76000", borderWidth: 2 }
            : undefined
        }
      >
        {d.source === "voice" && <AiNote />}
        <DraftFields />
        {Boolean(d.note) && <T>Ghi chú: {d.note}</T>}
        {!d.customerId && (
          <Btn
            disabled={busy || !d.customerName.trim()}
            tone="outline"
            onPress={() => void createParty()}
          >
            Thêm {d.customerName.trim() || "đối tác"} vào sổ
          </Btn>
        )}
        <ErrorNote text={error} />
        <Btn disabled={busy} onPress={() => void save()}>
          {busy ? "Đang lưu…" : "Xác nhận ghi sổ"}
        </Btn>
      </Card>
      <Btn
        tone="link"
        onPress={() =>
          router.replace(d.source === "voice" ? "/listening" : "/manual")
        }
      >
        {d.source === "voice" ? "Nói lại" : "Sửa khoản ghi"}
      </Btn>
    </Page>
  );
}
