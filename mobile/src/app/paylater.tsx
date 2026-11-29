import { router } from "expo-router";
import { Page, Title, Card, T, Btn } from "../../components/ui";
import { Hero, Row, AiNote, Fold } from "../../components/r3";
import { useLedger } from "../../lib/state";
import { formatVnd } from "../../lib/format";
export default function Paylater() {
  const { buy } = useLedger();
  const remaining =
    buy?.requestedAmount !== null &&
    buy?.requestedAmount !== undefined &&
    buy.suggestedAmount !== null
      ? Math.max(0, buy.requestedAmount - buy.suggestedAmount)
      : null;
  return (
    <Page>
      <Title title="Trả sau nhập hàng" />
      <Hero label="Trả sau nhập hàng" value="Cân nhắc cho đợt sau" />
      <Card>
        <T weight="bold" style={{ fontSize: 20 }}>
          Gợi ý MoMo Paylater
        </T>
        <T style={{ marginTop: 12 }}>
          {remaining === null
            ? "Hỏi AI về khoản nhập hàng để biết phần cần cân nhắc."
            : `Sau đợt đầu ${formatVnd(buy?.suggestedAmount ?? 0)}, phần còn lại là ${formatVnd(remaining)}.`}{" "}
          Chỉ cân nhắc trả sau khi chắc mình trả đúng hạn.
        </T>
        <AiNote />
        <Row
          name="Khoản cân nhắc · ước tính"
          value={remaining === null ? "Chưa có dữ liệu" : formatVnd(remaining)}
        />
        {["Hạn mức", "Phí", "Lãi"].map((n) => (
          <Row key={n} name={n} value="[Đang cập nhật]" />
        ))}
        <Fold label="Tìm hiểu thêm">
          <T>
            Hãy kiểm tra hạn mức được cấp, toàn bộ phí, lãi, hạn thanh toán và
            khả năng chi trả trước khi đăng ký với đơn vị cung cấp. Modebt không
            cấp hạn mức hoặc duyệt khoản trả sau.
          </T>
        </Fold>
        <T>Điều kiện do đơn vị cung cấp dịch vụ quyết định.</T>
        <Btn tone="outline" onPress={() => router.replace("/ask")}>
          Để sau
        </Btn>
      </Card>
    </Page>
  );
}
