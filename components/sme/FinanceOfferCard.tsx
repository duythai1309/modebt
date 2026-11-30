"use client";
import { useState } from "react";
import type { FinanceOffer } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { Sheet } from "@/components/ui/Sheet";

export function FinanceOfferCard({ offer }: { offer: FinanceOffer }) {
  const [details, setDetails] = useState(false);
  // "Để sau" hides only this card; a later answer that suggests the product shows it again.
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <section className="r5-offer" aria-label={"Gợi ý " + offer.name}>
      <span className="r5-provider">Gợi ý từ MoMo</span>
      <h3>{offer.name}</h3>
      <p className="r5-headline">{offer.headline}</p>
      {offer.amount !== null && (
        <div className="r5-amount">
          <span>
            {offer.id === "paylater"
              ? "Phần tiền cần cân nhắc"
              : "Tiền nhàn rỗi ước tính"}
          </span>
          <strong>{formatVnd(offer.amount)}</strong>
        </div>
      )}
      <ul>
        {offer.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      <p className="r5-note">{offer.note}</p>
      <div className="r5-offer-actions">
        <button
          type="button"
          className="primary"
          onClick={() => setDetails(true)}
        >
          Tìm hiểu thêm
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
        >
          Để sau
        </button>
      </div>
      {details && (
        <Sheet title={offer.name + " · MoMo"} onClose={() => setDetails(false)}>
          <p>{offer.headline}</p>
          {offer.reasons.map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
          <p>{offer.note}</p>
          <button
            type="button"
            className="primary"
            onClick={() => setDetails(false)}
          >
            Đã hiểu
          </button>
        </Sheet>
      )}
    </section>
  );
}
