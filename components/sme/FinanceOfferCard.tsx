"use client";
import { useState, useSyncExternalStore } from "react";
import type { FinanceOffer } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { Sheet } from "@/components/ui/Sheet";

const eventName = "modebt-offer-dismissed";
function subscribe(callback: () => void) {
  window.addEventListener(eventName, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(eventName, callback);
    window.removeEventListener("storage", callback);
  };
}
export function FinanceOfferCard({ offer }: { offer: FinanceOffer }) {
  const [details, setDetails] = useState(false);
  const dismissed = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem("modebt-offer-" + offer.id) === "1",
    () => false,
  );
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
          onClick={() => {
            sessionStorage.setItem("modebt-offer-" + offer.id, "1");
            window.dispatchEvent(new Event(eventName));
          }}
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
