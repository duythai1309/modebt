import { router } from "expo-router";
import { Page, Title, Card, T, Btn } from "../../components/ui";
import { OfferContent } from "../../components/FinanceOfferCard";
import { useOffers } from "../../lib/offer-state";
export default function Paylater() {
  const { selected, dismiss } = useOffers();
  return (
    <Page>
      <Title title={selected?.name ?? "Thông tin sản phẩm"} />
      <Card>
        {selected ? (
          <OfferContent offer={selected} />
        ) : (
          <T>
            Mở một gợi ý trong Hỏi AI hoặc Ngăn kéo ảo để xem thông tin sản
            phẩm.
          </T>
        )}
        <Btn
          tone="outline"
          onPress={() => {
            if (selected) dismiss(selected.id);
            if (router.canGoBack()) router.back();
            else router.replace("/ask");
          }}
        >
          Để sau
        </Btn>
      </Card>
    </Page>
  );
}
