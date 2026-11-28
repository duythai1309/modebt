import type { Tone } from "@/lib/contracts";
export function ToneTabs({
  value,
  onChange,
}: {
  value: Tone;
  onChange: (t: Tone) => void;
}) {
  return (
    <div className="chips segmented">
      {(
        [
          ["gentle", "Nhẹ nhàng"],
          ["clear", "Rõ ràng"],
          ["firm", "Nghiêm túc"],
        ] as const
      ).map(([tone, label]) => (
        <button
          key={tone}
          aria-pressed={value === tone}
          onClick={() => onChange(tone)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
