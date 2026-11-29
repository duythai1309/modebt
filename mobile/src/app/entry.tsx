import { router } from "expo-router";
import { Page, Title, H, Card, T, Btn } from "../../components/ui";
import { VoiceHero } from "../../components/cards";
import { useLedger, emptyDraft } from "../../lib/state";
export default function Entry() {
  const { setDraft, setScan } = useLedger();
  return (
    <Page>
      <Title title="Ghi bằng giọng nói" kicker="Ghi khoản mới" />
      <VoiceHero />
      <H>Nói như khi bán hàng</H>
      <Card>
        <T weight="bold" style={{ color: "#755368", marginBottom: 10 }}>
          MỘT CÂU MẪU
        </T>
        <T style={{ fontSize: 20, lineHeight: 29, marginBottom: 12 }}>
          “Quán cơm Bình Dân trả bảy mươi nghìn.”
        </T>
        <T>Modebt sẽ tách khách hàng, loại khoản và số tiền để bạn kiểm tra.</T>
      </Card>
      <Btn
        tone="outline"
        onPress={() => {
          setScan(null);
          router.push("/scan-invoice");
        }}
      >
        Chụp hóa đơn
      </Btn>
      <Btn
        tone="link"
        onPress={() => {
          setDraft(emptyDraft());
          router.push("/manual");
        }}
      >
        Nhập bằng tay
      </Btn>
    </Page>
  );
}
