import { useState } from "react";
import { View, Image } from "react-native";
import { router } from "expo-router";
import { Page, Title, T, Card, Btn, ErrorNote } from "./ui";
import { AiNote } from "./r3";
import { useLedger } from "../lib/state";
import { api, MOCK } from "../lib/client";
import { pickImage, imageForm } from "../lib/image-upload";
import type { ScanKind } from "../shared/contracts";
export function ScanCapture({ kind }: { kind: ScanKind }) {
  const { setScan, canWrite } = useLedger();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  async function pick(camera: boolean, sample = false) {
    setBusy(true);
    setError("");
    try {
      let upload: { form: FormData; dispose: () => void } | null = null;
      try {
        if (!sample) {
          const image = await pickImage(camera);
          if (!image) return;
          setPreview(image.uri);
          upload = await imageForm(image);
        }
        const result = await api.scan(upload?.form ?? new FormData(), kind);
        setScan(result);
        if (kind === "book") router.push("/scan-review");
      } finally {
        upload?.dispose();
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Chưa đọc được ảnh. Bạn thử lại nhé.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title={kind === "book" ? "Chụp sổ cũ" : "Chụp hóa đơn"} />
      <Card>
        <T weight="bold" style={{ fontSize: 20, marginBottom: 12 }}>
          {kind === "book" ? "Căn trang sổ vào khung" : "Phiếu giao hàng"}
        </T>
        {preview ? (
          <Image
            source={{ uri: preview }}
            style={{ width: "100%", height: 260, resizeMode: "contain" }}
          />
        ) : (
          <View
            style={{
              borderRadius: 18,
              backgroundColor: "#33483F",
              padding: 18,
              minHeight: 250,
              justifyContent: "center",
            }}
          >
            <View
              style={{
                borderWidth: 2,
                borderStyle: "dashed",
                borderColor: "#BCDBCD",
                padding: 18,
              }}
            >
              <T weight="bold" style={{ color: "#F9E9C6", fontSize: 24 }}>
                Sổ bán hàng
              </T>
              {[
                "Góc Phố",
                "Sửa xe 24h",
                "Cơm Bình Dân",
                "Bánh Ngọt Ngào",
                "Sao Việt",
                "Tri Thức",
              ].map((n) => (
                <T
                  key={n}
                  style={{
                    color: "#F9E9C6",
                    borderBottomWidth: 1,
                    borderColor: "#BCDBCD66",
                    paddingVertical: 3,
                  }}
                >
                  {n}
                </T>
              ))}
            </View>
          </View>
        )}
        <T style={{ marginVertical: 14 }}>
          Giữ thẳng máy để thấy đủ bốn góc và các dòng tiền. Ảnh chỉ dùng để đọc
          khoản ghi.
        </T>
        <AiNote />
        <ErrorNote text={error} />
        {canWrite && (
          <>
            <Btn disabled={busy} onPress={() => void pick(true)}>
              {busy
                ? "Đang đọc ảnh…"
                : kind === "book"
                  ? "Chụp trang sổ"
                  : "Chụp hóa đơn"}
            </Btn>
            <Btn
              disabled={busy}
              tone="outline"
              onPress={() => void pick(false)}
            >
              Chọn ảnh có sẵn
            </Btn>
            {MOCK && (
              <Btn
                disabled={busy}
                tone="link"
                onPress={() => void pick(false, true)}
              >
                Dùng ảnh mẫu
              </Btn>
            )}
          </>
        )}
      </Card>
    </Page>
  );
}
