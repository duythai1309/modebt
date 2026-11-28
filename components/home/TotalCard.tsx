"use client";
import { useState } from "react";
import { Eye, EyeOff, ShieldAlert } from "lucide-react";
import type { CustomerSummary } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
export function TotalCard({
  customers,
  shopName,
}: {
  customers: CustomerSummary[];
  shopName: string;
}) {
  const [hidden, setHidden] = useState(false);
  return (
    <section className="hero home-hero">
      <p className="hero-kicker">Hôm nay bán hàng an tâm nhé!</p>
      <h1>{shopName}</h1>
      <div className="row total-label">
        <span>Đang cho chưa thu</span>
        <button
          className="icon-button"
          aria-label={hidden ? "Hiện số tiền" : "Ẩn số tiền"}
          aria-pressed={hidden}
          onClick={() => setHidden(!hidden)}
        >
          {hidden ? <EyeOff size={21} /> : <Eye size={21} />}
        </button>
      </div>
      <div className="big" data-testid="home-total">
        {hidden
          ? "••••••"
          : formatVnd(
              customers.reduce((s, c) => s + Math.max(0, c.balance), 0),
            )}
      </div>
      <p className="hero-meta">
        {customers.filter((c) => c.balance > 0).length} khách còn chưa thu{" "}
        <span>·</span> <ShieldAlert size={17} aria-hidden="true" />{" "}
        {customers.filter((c) => c.risk.level === "high").length} cần lưu ý
      </p>
    </section>
  );
}
