import { useState, useRef } from "react";

import { router } from "expo-router";
import { Page, Title, Card, T, Btn, Field, Choice, ErrorNote } from "./ui";
import { Hero, Fold, AiNote } from "./r3";
import { useLedger } from "../lib/state";
import { api } from "../lib/client";
import { formatVnd, amount, labels } from "../lib/format";
import {
  reviewLines,
  importBody,
  type ReviewLine,
} from "../lib/scan-validation";
export function ScanReview({ invoice = false }: { invoice?: boolean }) {
  const { scan, setScan, refresh, notify, canWrite } = useLedger();
  const [lines, setLines] = useState(() => reviewLines(scan?.lines ?? []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  function patch(i: number, p: Partial<ReviewLine>) {
    setLines((rows) => rows.map((r, n) => (n === i ? { ...r, ...p } : r)));
  }
  async function save() {
    if (saving.current) return;
    setError("");
    try {
      const body = importBody(lines);
      saving.current = true;
      setBusy(true);
      const result = await api.importEntries(body);
      await refresh();
      setScan(null);
      notify(`Đã đưa ${result.createdEntries} khoản vào sổ.`);
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa nhập được.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  if (!scan || !lines.length)
    return (
      <Page>
        <Title title="Chưa có ảnh để duyệt" />
        <Btn onPress={() => router.replace("/scan-book")}>Chụp trang sổ</Btn>
      </Page>
    );
  const count = lines.filter((l) => l.selected).length;
  return (
    <Page>
      <Title title={invoice ? "Chụp hóa đơn" : "Duyệt trang sổ"} />
      {!invoice && (
        <Hero
          label={`${lines.length} dòng đã đọc`}
          value={`${lines.filter((l) => l.confidence < 0.6 && !l.checked).length} dòng cần kiểm tra`}
        />
      )}
      <Card>
        <T weight="bold" style={{ fontSize: 20 }}>
          {invoice ? "Phiếu giao hàng" : "Đối chiếu với sổ giấy"}
        </T>
        <AiNote />
        {scan.warnings.map((w) => (
          <T key={w} style={{ color: "#875006", marginBottom: 8 }}>
            {w}
          </T>
        ))}
        {lines.map((l, i) => (
          <Fold
            key={i}
            label={
              invoice
                ? "Nhà cung cấp và khoản nhập"
                : `${l.partyName} · ${formatVnd(amount(l.amountText))}${l.confidence < 0.6 ? " · Chữ mờ" : ""}`
            }
            initial={invoice}
          >
            {!invoice && (
              <Choice
                label={`Loại khoản ${i + 1}`}
                value={l.kind}
                options={Object.entries(labels)
                  .filter(([k]) =>
                    l.role === "supplier"
                      ? k === "purchase" || k === "payout"
                      : k === "credit" || k === "payment",
                  )
                  .map(([value, label]) => ({ value, label }))}
                onChange={(v) => patch(i, { kind: v as ReviewLine["kind"] })}
              />
            )}
            <Field
              label={invoice ? "Nhà cung cấp" : `Tên trong sổ ${i + 1}`}
              value={l.partyName}
              onChangeText={(v) => patch(i, { partyName: v, partyId: null })}
            />
            <Field
              label={invoice ? "Tổng tiền" : `Số tiền dòng ${i + 1}`}
              value={l.amountText}
              onChangeText={(v) => patch(i, { amountText: v })}
              keyboardType="numeric"
            />
            {!invoice && (
              <Field
                label={`Ngày nếu có ${i + 1} (YYYY-MM-DD)`}
                value={l.date ?? ""}
                onChangeText={(v) => patch(i, { date: v || null })}
              />
            )}
            {l.kind === "purchase" && (
              <Field
                label="Hạn trả (YYYY-MM-DD)"
                value={l.dueDate ?? ""}
                onChangeText={(v) => patch(i, { dueDate: v || null })}
              />
            )}
            {l.items.map((item, j) => (
              <Fold key={j} label={item.name}>
                <Field
                  label={`Tên hàng ${j + 1}`}
                  value={item.name}
                  onChangeText={(v) =>
                    patch(i, {
                      items: l.items.map((it, n) =>
                        n === j ? { ...it, name: v } : it,
                      ),
                    })
                  }
                />
                <Field
                  label={`Thành tiền ${j + 1}`}
                  value={String(Math.round(item.qty * (item.unitPrice ?? 0)))}
                  keyboardType="numeric"
                  onChangeText={(v) =>
                    patch(i, {
                      items: l.items.map((it, n) =>
                        n === j ? { ...it, qty: 1, unitPrice: amount(v) } : it,
                      ),
                    })
                  }
                />
              </Fold>
            ))}
            {l.confidence < 0.6 && (
              <Btn
                tone={l.checked ? "primary" : "outline"}
                onPress={() => patch(i, { checked: !l.checked })}
              >
                {l.checked
                  ? "Đã đối chiếu dòng này"
                  : "Tôi đã đối chiếu với ảnh gốc"}
              </Btn>
            )}
            <Btn
              tone="outline"
              onPress={() => patch(i, { selected: !l.selected })}
            >
              {l.selected ? "Bỏ dòng này" : "Đưa dòng này vào sổ"}
            </Btn>
          </Fold>
        ))}
        <ErrorNote text={error} />
        {canWrite && (
          <Btn disabled={busy} onPress={() => void save()}>
            {busy
              ? "Đang lưu…"
              : invoice
                ? "Lưu nhập hàng chịu"
                : `Đưa ${count} khoản vào sổ`}
          </Btn>
        )}
        <Btn
          tone="link"
          disabled={busy}
          onPress={() => {
            setScan(null);
            router.replace(invoice ? "/scan-invoice" : "/scan-book");
          }}
        >
          Từ chối · Chụp hoặc chọn ảnh khác
        </Btn>
      </Card>
    </Page>
  );
}
