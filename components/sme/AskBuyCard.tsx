import type { AskBuyResponse } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { CashflowChart } from "./FinanceVisuals";
export function AskBuyCard({ result }: { result: AskBuyResponse }) {
  return (
    <section className="r4-buy-card">
      <div className="r3-hero">
        <span>Ước tính theo sổ hôm nay</span>
        <h2>{result.headline}</h2>
      </div>
      <div className="r3-suggestion">
        <span>Khoản gợi ý ước tính</span>
        <strong>
          {result.suggestedAmount === null
            ? "Chưa xác định"
            : formatVnd(result.suggestedAmount)}
        </strong>
      </div>
      {result.reasons.map((r) => (
        <p className="r3-reason" key={r}>
          {r}
        </p>
      ))}
      <h3>Dòng tiền 14 ngày tới</h3>
      <CashflowChart days={result.cashflow} />
      {result.paylaterSuggested && (
        <details className="r3-paylater">
          <summary>Thông tin trả sau nhập hàng</summary>
          <h3>Cân nhắc cho đợt nhập tiếp theo</h3>
          <p>
            Hạn mức [Đang cập nhật] · Phí [Đang cập nhật] · Lãi [Đang cập nhật]
          </p>
          <p>
            Điều kiện do đơn vị cung cấp dịch vụ quyết định. Chỉ cân nhắc khi
            chắc mình trả đúng hạn.
          </p>
        </details>
      )}
    </section>
  );
}
