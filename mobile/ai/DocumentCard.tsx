import { View } from "react-native";
import {
  AlertTriangle,
  BookOpen,
  CircleCheck,
  FileText,
  PenLine,
} from "lucide-react-native";
import { T } from "../components/ui";
import type {
  DocCheck,
  DocField,
  DocParty,
  ScanDoc,
  ScanLine,
} from "../shared/contracts";
import { A, shortDate, vnd } from "./theme";

const LOW = 0.6;
const DOC_LABEL: Record<ScanDoc["docType"], string> = {
  vat_invoice: "Hoá đơn GTGT",
  sales_invoice: "Hoá đơn bán hàng",
  delivery_note: "Phiếu giao hàng",
  receipt: "Biên lai / phiếu thu",
  other: "Chứng từ",
};
const CHECK_LABEL: Record<DocCheck["rule"], string> = {
  items_sum: "Cộng các dòng",
  vat_math: "Tiền thuế",
  total_math: "Tổng thanh toán",
  words_match: "Số tiền bằng chữ",
  date_valid: "Ngày",
  tax_code_valid: "Mã số thuế",
};

const low = (f?: DocField<unknown> | null) =>
  !!f && f.value !== null && f.confidence < LOW;
const iso = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${shortDate(s)}/${s.slice(0, 4)}` : s;
const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

/** What the AI read from an invoice/receipt photo. Numbers are cross-checked by code. */
export function DocumentCard({ doc }: { doc: ScanDoc }) {
  const lowCount = [
    doc.invoiceNo,
    doc.issueDate,
    doc.seller.name,
    doc.buyer.name,
    doc.subtotal,
    doc.vatAmount,
    doc.total,
  ].filter(low).length;
  const failed = doc.checks.filter((c) => !c.ok);
  const meta = [
    doc.formNo.value && `Mẫu ${doc.formNo.value}`,
    doc.series.value && `Ký hiệu ${doc.series.value}`,
    doc.invoiceNo.value && `Số ${doc.invoiceNo.value}`,
  ].filter(Boolean) as string[];
  return (
    <View testID="document-card" style={box}>
      {!!doc.pending?.length && (
        <T
          testID="document-pending"
          accessibilityLiveRegion="polite"
          style={{ fontSize: 12, color: A.warn }}
        >
          Đang kiểm tra lại…
        </T>
      )}
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <View style={iconBox}>
          <FileText size={20} color={A.brand} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold" style={{ fontSize: 16 }}>
            {DOC_LABEL[doc.docType]}
          </T>
          <T style={{ fontSize: 13, color: A.muted }} numberOfLines={2}>
            {meta.length ? meta.join(" · ") : "Không thấy số hoá đơn"}
            {doc.issueDate.value ? ` · ${iso(doc.issueDate.value)}` : ""}
          </T>
        </View>
        {doc.handwritten && (
          <View style={chip(A.tint)}>
            <PenLine size={12} color={A.brand} />
            <T weight="bold" style={{ fontSize: 11, color: A.brand }}>
              Viết tay
            </T>
          </View>
        )}
      </View>

      {(lowCount > 0 || failed.length > 0) && (
        <View
          style={{
            flexDirection: "row",
            gap: 6,
            backgroundColor: A.warnSoft,
            borderRadius: 10,
            padding: 8,
          }}
        >
          <AlertTriangle size={16} color={A.warn} style={{ marginTop: 2 }} />
          <T style={{ flex: 1, fontSize: 13, lineHeight: 19, color: A.warn }}>
            {failed.length
              ? `${failed.length} phép đối chiếu chưa khớp — xem phần tô vàng trước khi ghi.`
              : `${lowCount} chỗ chữ mờ, đã tô vàng để bạn kiểm tra.`}
          </T>
        </View>
      )}

      <PartyRow label="Bên bán" p={doc.seller} />
      <PartyRow label="Bên mua" p={doc.buyer} />

      {doc.items.length === 0 && doc.pending?.includes("items") && (
        <T
          testID="document-items-pending"
          style={{
            fontSize: 14,
            color: A.muted,
            padding: 10,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: A.line,
          }}
        >
          Đang đọc dòng hàng…
        </T>
      )}
      {doc.items.length > 0 && (
        <View
          style={{
            borderRadius: 12,
            borderWidth: 1,
            borderColor: A.line,
            overflow: "hidden",
          }}
        >
          {doc.items.slice(0, 8).map((it, i) => (
            <View
              key={i}
              style={{
                padding: 10,
                gap: 2,
                borderTopWidth: i ? 1 : 0,
                borderColor: A.line,
                backgroundColor: it.confidence < LOW ? A.warnSoft : "white",
              }}
            >
              <View style={{ flexDirection: "row", gap: 8 }}>
                <T
                  weight="semi"
                  style={{ flex: 1, fontSize: 14, lineHeight: 20 }}
                >
                  {it.name}
                </T>
                <T weight="bold" style={{ fontSize: 14 }}>
                  {it.amount !== null ? vnd(it.amount) : "—"}
                </T>
              </View>
              {doc.pending?.includes(`items.${i}.amount`) && (
                <T style={{ fontSize: 11, color: A.warn }}>
                  Đang kiểm tra lại…
                </T>
              )}
              {(it.qty !== null || it.unit || it.unitPrice !== null) && (
                <T style={{ fontSize: 12, color: A.muted }}>
                  {[
                    it.qty !== null
                      ? `${it.qty}${it.unit ? " " + it.unit : ""}`
                      : it.unit,
                    it.unitPrice !== null ? `× ${vnd(it.unitPrice)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </T>
              )}
              {it.note ? (
                <T style={{ fontSize: 12, lineHeight: 17, color: A.muted }}>
                  {it.note}
                </T>
              ) : null}
            </View>
          ))}
          {doc.items.length > 8 && (
            <T style={{ fontSize: 12, color: A.muted, padding: 8 }}>
              +{doc.items.length - 8} dòng hàng khác
            </T>
          )}
        </View>
      )}

      <View style={{ gap: 2 }}>
        <Money
          label="Cộng tiền hàng"
          f={doc.subtotal}
          pending={doc.pending?.includes("subtotal")}
        />
        {doc.nonTaxable.value ? (
          <Money
            label="Không chịu thuế GTGT"
            f={doc.nonTaxable}
            pending={doc.pending?.includes("nonTaxable")}
          />
        ) : null}
        {doc.vatAmount.value !== null || doc.vatRate.value !== null ? (
          <Money
            label={`Thuế GTGT${doc.vatRate.value !== null ? " " + pct(doc.vatRate.value) : ""}`}
            f={doc.vatAmount}
            pending={
              doc.pending?.includes("vatAmount") ||
              doc.pending?.includes("vatRate")
            }
          />
        ) : null}
        <Money
          label="Tổng thanh toán"
          f={doc.total}
          pending={doc.pending?.includes("total")}
          strong
        />
      </View>
      {doc.totalInWords.value ? (
        <T
          style={{
            fontSize: 13,
            lineHeight: 19,
            fontStyle: "italic",
            color: A.muted,
            backgroundColor: low(doc.totalInWords) ? A.warnSoft : "transparent",
          }}
        >
          Bằng chữ: {doc.totalInWords.value}
          {doc.pending?.includes("totalInWords") ? " · Đang kiểm tra lại…" : ""}
        </T>
      ) : null}

      {doc.checks.length > 0 && (
        <View
          testID="document-checks"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
        >
          {doc.checks.map((c) => (
            <View
              key={c.rule}
              accessibilityLabel={`${CHECK_LABEL[c.rule]} ${c.ok ? "khớp" : "chưa khớp"}: ${c.detail}`}
              style={chip(c.ok ? A.inSoft : A.dangerSoft)}
            >
              {c.ok ? (
                <CircleCheck size={13} color={A.in} />
              ) : (
                <AlertTriangle size={13} color={A.danger} />
              )}
              <T
                weight="semi"
                style={{ fontSize: 12, color: c.ok ? A.in : A.danger }}
              >
                {CHECK_LABEL[c.rule]} {c.ok ? "khớp" : "lệch"}
              </T>
            </View>
          ))}
        </View>
      )}
      {failed.map((c) => (
        <T
          key={c.rule}
          style={{ fontSize: 12, lineHeight: 17, color: A.danger }}
        >
          • {CHECK_LABEL[c.rule]}: {c.detail}
        </T>
      ))}
    </View>
  );
}

function PartyRow({ label, p }: { label: string; p: DocParty }) {
  if (!p.name.value && !p.taxCode.value) return null;
  const warn = low(p.name) || low(p.taxCode);
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        paddingVertical: 6,
        paddingHorizontal: warn ? 8 : 0,
        borderRadius: 8,
        backgroundColor: warn ? A.warnSoft : "transparent",
      }}
    >
      <T style={{ width: 64, fontSize: 13, color: A.muted }}>{label}</T>
      <View style={{ flex: 1 }}>
        <T weight="semi" style={{ fontSize: 14, lineHeight: 20 }}>
          {p.name.value ?? "Không đọc được tên"}
        </T>
        {(p.taxCode.value || p.phone.value) && (
          <T style={{ fontSize: 12, color: A.muted }}>
            {[p.taxCode.value && `MST ${p.taxCode.value}`, p.phone.value]
              .filter(Boolean)
              .join(" · ")}
          </T>
        )}
      </View>
    </View>
  );
}

function Money({
  label,
  f,
  strong,
  pending,
}: {
  label: string;
  f: DocField<number>;
  strong?: boolean;
  pending?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        paddingVertical: strong ? 6 : 3,
        paddingHorizontal: low(f) ? 6 : 0,
        borderRadius: 6,
        backgroundColor: low(f) ? A.warnSoft : "transparent",
        borderTopWidth: strong ? 1 : 0,
        borderColor: A.line,
        marginTop: strong ? 4 : 0,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T
          weight={strong ? "bold" : "regular"}
          style={{
            fontSize: strong ? 15 : 14,
            color: strong ? A.ink : A.muted,
          }}
        >
          {label}
        </T>
        {pending && (
          <T style={{ fontSize: 11, color: A.warn }}>Đang kiểm tra lại…</T>
        )}
      </View>
      <T weight="bold" style={{ fontSize: strong ? 20 : 14 }}>
        {f.value !== null ? vnd(f.value) : "—"}
      </T>
    </View>
  );
}

/** A photographed page of the credit book: one row per customer line. */
export function BookLinesCard({ lines }: { lines: ScanLine[] }) {
  const total = lines.reduce((s, l) => s + (l.amount ?? 0), 0);
  const unsure = lines.filter(
    (l) => l.confidence < LOW || l.amount === null,
  ).length;
  return (
    <View testID="book-lines-card" style={box}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <View style={iconBox}>
          <BookOpen size={20} color={A.brand} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold" style={{ fontSize: 16 }}>
            Trang sổ · {lines.length} dòng
          </T>
          <T style={{ fontSize: 13, color: A.muted }}>
            Tổng {vnd(total)}
            {unsure ? ` · ${unsure} dòng cần kiểm tra` : ""}
          </T>
        </View>
      </View>
      {lines.slice(0, 12).map((l, i) => {
        const warn = l.confidence < LOW || l.amount === null;
        return (
          <View
            key={i}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingVertical: 7,
              paddingHorizontal: warn ? 6 : 0,
              borderRadius: 6,
              borderTopWidth: 1,
              borderColor: A.line,
              backgroundColor: warn ? A.warnSoft : "transparent",
            }}
          >
            <T numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>
              {l.partyName || "Không rõ tên"}
              {l.partyId ? "" : " (mới)"}
            </T>
            {l.date ? (
              <T style={{ fontSize: 12, color: A.muted }}>
                {shortDate(l.date)}
              </T>
            ) : null}
            <T
              weight="bold"
              style={{
                fontSize: 15,
                color: l.kind === "payment" ? A.in : A.ink,
              }}
            >
              {l.kind === "payment" ? "Trả " : ""}
              {l.amount !== null ? vnd(l.amount) : "—"}
            </T>
          </View>
        );
      })}
      {lines.length > 12 && (
        <T style={{ fontSize: 13, color: A.muted }}>
          +{lines.length - 12} dòng khác
        </T>
      )}
    </View>
  );
}

const box = {
  backgroundColor: "white",
  borderRadius: 18,
  borderWidth: 1,
  borderColor: A.line,
  padding: 14,
  gap: 10,
};
const iconBox = {
  width: 40,
  height: 40,
  borderRadius: 12,
  backgroundColor: A.tint,
  alignItems: "center" as const,
  justifyContent: "center" as const,
};
const chip = (bg: string) => ({
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 4,
  paddingHorizontal: 8,
  paddingVertical: 4,
  borderRadius: 999,
  backgroundColor: bg,
});
