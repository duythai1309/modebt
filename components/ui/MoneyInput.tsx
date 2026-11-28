import {parseAmountVi} from "@/lib/core/vi";
import { formatVnd } from "@/lib/core/format";
export function MoneyInput({
  value,
  onChange,
  keypad = true,
}: {
  value: number;
  onChange: (v: number) => void;
  keypad?: boolean;
}) {
  const limit = 10_000_000_000;
  return (
    <div className="money-control">
      <label>
        Số tiền <span className="muted">(đ)</span>
        <input
          aria-label="Số tiền"
          data-testid="entry-amount"
          className="money-input"
          inputMode="numeric"
          value={value ? formatVnd(value) : ""}
          placeholder="0"
          onChange={(e) =>
            onChange(e.target.value.includes("-")?0:Math.min(limit,parseAmountVi(e.target.value.replace(/đ$/, ""))??Number(e.target.value.replace(/\D/g, ""))))
          }
        />
      </label>
      {keypad && (
        <>
          <div className="chips money-chips">
            {[10, 20, 50, 100].map((n) => (
              <button
                type="button"
                key={n}
                onClick={() => onChange(Math.min(limit, value + n * 1000))}
              >
                +{n}k
              </button>
            ))}
          </div>

        </>
      )}
    </div>
  );
}
