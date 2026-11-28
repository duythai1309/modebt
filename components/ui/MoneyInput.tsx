import { parseAmountVi } from "@/lib/core/vi";
import { formatVnd } from "@/lib/core/format";
export function MoneyInput({
  value,
  onChange,
  keypad = true,
  label = "Số tiền",
}: {
  value: number;
  onChange: (v: number) => void;
  keypad?: boolean;
  label?: string;
}) {
  const limit = 10_000_000_000;
  return (
    <div className="money-control">
      <label>
        <span>{label}</span>
        <span className="money-field">
          <input
            aria-label="Số tiền"
            data-testid="entry-amount"
            className="money-input"
            inputMode="numeric"
            value={value ? formatVnd(value).slice(0, -1) : ""}
            placeholder="0"
            onChange={(e) =>
              onChange(
                e.target.value.includes("-")
                  ? 0
                  : Math.min(
                      limit,
                      parseAmountVi(e.target.value) ??
                        Number(e.target.value.replace(/\D/g, "")),
                    ),
              )
            }
          />
          <span aria-hidden="true">đ</span>
        </span>
      </label>
      {keypad && (
        <div className="chips money-chips">
          {[10, 20, 50, 100].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onChange(Math.min(limit, value + n * 1000))}
            >
              +{n}k
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
