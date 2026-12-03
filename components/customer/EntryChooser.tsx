"use client";
import { Sheet } from "@/components/ui/Sheet";
import { ENTRY_CHOICES, ENTRY_SHEETS } from "@/lib/client/entry-draft";
import type { EntryKind } from "@/lib/contracts";
import "./entry.css";
const hints = {
  credit: "Ghi tiền khách mua hàng chưa trả.",
  payment: "Ghi số tiền khách vừa trả cho tiệm.",
  purchase: "Ghi tiền hàng tiệm sẽ trả nhà cung cấp.",
};
export function EntryChooser({
  onChoose,
  onClose,
}: {
  onChoose: (kind: EntryKind) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Bạn muốn ghi khoản nào?" onClose={onClose}>
      <div className="entry-choices">
        {ENTRY_CHOICES.map((kind, i) => (
          <button
            type="button"
            key={kind}
            onClick={() => onChoose(kind)}
            autoFocus={i === 0}
          >
            <strong>{ENTRY_SHEETS[kind].title}</strong>
            <span>{hints[kind]}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
