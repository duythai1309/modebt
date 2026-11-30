import { useState, useCallback } from "react";
import { View, Modal, ScrollView } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T, Btn, C, H } from "./ui";
import { useResource, ResourceState } from "./r3";
import type { FinanceOffer } from "../shared/contracts";
import { useOffers } from "../lib/offer-state";
import { useLedger } from "../lib/state";
import { api } from "../lib/client";
import { formatVnd } from "../lib/format";

export function OfferContent({ offer }: { offer: FinanceOffer }) {
  return (
    <View style={{ gap: 12 }}>
      <T weight="semi" style={{ color: C.brand }}>
        Gợi ý từ MoMo
      </T>
      <T weight="bold" style={{ fontSize: 23, lineHeight: 30 }}>
        {offer.name}
      </T>
      <T weight="semi">{offer.headline}</T>
      {offer.reasons.map((reason, i) => (
        <T key={i}>{reason}</T>
      ))}
      {offer.amount !== null && (
        <View style={{ gap: 4 }}>
          <T>Số tiền cân nhắc</T>
          <T
            weight="bold"
            style={{ fontSize: 24, lineHeight: 31, color: C.brand }}
          >
            {formatVnd(offer.amount)}
          </T>
        </View>
      )}
      <T style={{ color: C.muted }}>{offer.note}</T>
    </View>
  );
}
export function FinanceOfferCard({ offer }: { offer: FinanceOffer }) {
  const { select } = useOffers();
  const [open, setOpen] = useState(false);
  // "Để sau" hides only this card; a later answer that suggests the product shows it again.
  const [dismissed, setDismissed] = useState(false);
  const insets = useSafeAreaInsets();
  if (dismissed) return null;
  return (
    <View
      testID={`offer-${offer.id}`}
      style={{
        padding: 16,
        borderRadius: 18,
        backgroundColor: "#FCE7F3",
        borderWidth: 1,
        borderColor: "#EABFD7",
        gap: 12,
      }}
    >
      <OfferContent offer={offer} />
      <Btn onPress={() => setOpen(true)}>Tìm hiểu thêm</Btn>
      <Btn tone="outline" onPress={() => setDismissed(true)}>
        Để sau
      </Btn>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#28192399",
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 16,
            paddingTop: insets.top + 16,
            paddingBottom: insets.bottom + 16,
          }}
        >
          <ScrollView
            accessibilityViewIsModal
            style={{
              flexGrow: 0,
              maxHeight: "100%",
              maxWidth: 460,
              width: "100%",
              backgroundColor: "white",
              borderRadius: 22,
            }}
            contentContainerStyle={{ padding: 20, gap: 16 }}
          >
            <OfferContent offer={offer} />
            <T>
              Đây là thông tin để cân nhắc. Anh/chị kiểm tra thông tin hiện hành
              với MoMo và đối tác trước khi quyết định.
            </T>
            <Btn
              onPress={() => {
                select(offer);
                setOpen(false);
                router.push("/paylater");
              }}
            >
              Xem thông tin sản phẩm
            </Btn>
            <Btn tone="outline" onPress={() => setOpen(false)}>
              Đóng
            </Btn>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
export function FinanceOffers({ version }: { version?: unknown }) {
  const { data } = useLedger();
  const load = useResource(
    useCallback(() => api.getOffers(), []),
    version ?? data,
  );
  const offers = load.value ?? [];
  return (
    <View style={{ gap: 12, marginVertical: 12 }}>
      <H>Gợi ý tài chính</H>
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      {!load.pending && !load.error && offers.length === 0 && (
        <T>Chưa có gợi ý phù hợp lúc này.</T>
      )}
      {!load.error &&
        offers.map((offer) => (
          <FinanceOfferCard key={offer.id} offer={offer} />
        ))}
    </View>
  );
}
