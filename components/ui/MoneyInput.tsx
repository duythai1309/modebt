import { Delete } from "lucide-react";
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
  const append = (digits: string) =>
    onChange(Math.min(limit, Number(`${value || ""}${digits}`)));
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
            onChange(Math.min(limit, Number(e.target.value.replace(/\D/g, ""))))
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
          <div className="keypad" role="group" aria-label="Bàn phím số tiền">
            {[
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "000",
              "0",
              "back",
            ].map((key) => (
              <button
                type="button"
                key={key}
                aria-label={key === "back" ? "Xóa một số" : `Nhập ${key}`}
                onClick={() =>
                  key === "back"
                    ? onChange(Math.floor(value / 10))
                    : append(key)
                }
              >
                {key === "back" ? <Delete size={24} aria-hidden="true" /> : key}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
