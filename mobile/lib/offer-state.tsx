import { createContext, useContext, useState, type ReactNode } from "react";
import type { FinanceOffer, FinanceOfferId } from "../shared/contracts";
import { useLedger } from "./state";

type OffersState = {
  hidden: FinanceOfferId[];
  selected: FinanceOffer | null;
  select: (offer: FinanceOffer) => void;
  dismiss: (id: FinanceOfferId) => void;
};
const Context = createContext<OffersState | null>(null);
function Session({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState<FinanceOfferId[]>([]);
  const [selected, select] = useState<FinanceOffer | null>(null);
  return (
    <Context.Provider
      value={{
        hidden,
        selected,
        select,
        dismiss: (id) =>
          setHidden((ids) => (ids.includes(id) ? ids : [...ids, id])),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function OfferProvider({ children }: { children: ReactNode }) {
  const { data } = useLedger();
  return (
    <Session key={`${data?.shop.id ?? ""}:${data?.me.userId ?? ""}`}>
      {children}
    </Session>
  );
}
export function useOffers() {
  const value = useContext(Context);
  if (!value) throw new Error("Thiếu phiên gợi ý tài chính.");
  return value;
}
