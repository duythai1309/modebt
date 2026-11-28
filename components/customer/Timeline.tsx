import type { Entry } from "@/lib/contracts";
import { formatDay, formatVnd } from "@/lib/core/format";
export function Timeline({
  entries,
  onSelect,
}: {
  entries: Entry[];
  onSelect: (e: Entry) => void;
}) {
  const groups = Map.groupBy(entries, (e) =>
    new Date(e.occurredAt).toLocaleDateString("vi-VN"),
  );
  return (
    <section>
      <h2>Từng lần ghi sổ</h2>
      {!entries.length && (
        <p className="muted">Sổ còn mới. Ghi khoản đầu tiên ở phía trên nhé.</p>
      )}
      {[...groups].map(([day, es]) => (
        <div key={day}>
          <h3 className="muted">{formatDay(es[0].occurredAt)}</h3>
          {es.map((e) => (
            <button
              className="timeline-entry"
              key={e.id}
              disabled={!!e.voidedAt}
              onClick={() => onSelect(e)}
            >
              <span className={`row ${e.voidedAt ? "voided" : ""}`}>
                <span>{e.kind === "credit" ? "Ghi sổ" : "Nhận tiền"}</span>
                <strong className={e.kind === "credit" ? "debt" : "positive"}>
                  {e.kind === "credit" ? "+" : "−"}
                  {formatVnd(e.amount)}
                </strong>
              </span>
              {e.items.length > 0 && (
                <span className="muted">
                  {e.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
                </span>
              )}
              {e.note && <div className="muted">{e.note}</div>}
              {e.voidedAt && <div>Đã hủy: {e.voidReason}</div>}
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}
