import { useAgent } from "../lib/agent-state";
import { useState, useSyncExternalStore } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { T } from "../components/ui";
import { A } from "./theme";
import {
  accountIdentity,
  apiToken,
  subscribeIdentity,
  API_URL,
  MOCK,
  NEED_LOGIN,
} from "../lib/client";
import { useLedger } from "../lib/state";
import { supabase, ensureSession, peekSession } from "../lib/session";
import {
  formatPhone,
  phoneFromEmail,
  phoneLoginNotice,
  type PhoneLoginResult,
} from "../shared/phone-login";
const button = {
  minHeight: 48,
  borderRadius: 24,
  backgroundColor: A.brand,
  justifyContent: "center" as const,
  alignItems: "center" as const,
  paddingHorizontal: 16,
};
async function cookieRequest(path: string, body: unknown) {
  const r = await fetch(`${API_URL}/api/session/${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(data.error ?? "Chưa kết nối được. Bạn thử lại nhé.");
  return data;
}
async function tokenPhoneLogin(phone: string): Promise<PhoneLoginResult> {
  const session = await peekSession();
  const r = await fetch(`${API_URL}/api/session/phone`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: JSON.stringify({ phone }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new Error(data.error ?? "Chưa kết nối được. Bạn thử lại nhé.");
  if (data.tokenHash) {
    const { error } = await supabase().auth.verifyOtp({
      token_hash: data.tokenHash,
      type: "email",
    });
    if (error) throw new Error("Chưa mở được sổ cho số này. Bạn thử lại nhé.");
  }
  return data;
}
function LoginContent({ onDone }: { onDone: () => void }) {
  const { refresh, data } = useLedger();
  const [phone, setPhone] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const identity = accountIdentity();
  const cookie =
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    API_URL === window.location.origin &&
    identity?.source !== "local";
  const current = phoneFromEmail(identity?.email);
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const result = cookie
        ? await cookieRequest("phone", { phone })
        : await tokenPhoneLogin(phone);
      setNotice(phoneLoginNotice(result));
      await apiToken(true);
      await refresh();
      setPhone("");
      setTimeout(onDone, 1200);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Chưa kết nối được. Bạn thử lại nhé.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 14 }}>
      <T weight="bold" style={{ fontSize: 22 }}>
        Dùng chung sổ trên các thiết bị
      </T>
      <T style={{ fontSize: 15, lineHeight: 22, color: A.muted }}>
        Nhập cùng một số điện thoại trên điện thoại và máy tính để xem chung sổ
        và lịch sử trò chuyện.
      </T>
      {current ? <T>Đang dùng sổ của số {formatPhone(current)}.</T> : null}
      <T>Số điện thoại</T>
      <TextInput
        accessibilityLabel="Số điện thoại"
        value={phone}
        onChangeText={setPhone}
        editable={!busy}
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder="0912 345 678"
        style={{
          minHeight: 48,
          borderWidth: 1,
          borderColor: A.line,
          borderRadius: 12,
          padding: 12,
          color: A.ink,
        }}
      />
      {notice ? <T accessibilityLiveRegion="polite">{notice}</T> : null}
      {error ? (
        <T accessibilityRole="alert" style={{ color: A.danger }}>
          {error}
        </T>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Vào sổ bằng số điện thoại"
        disabled={busy || !phone.trim()}
        onPress={() => void submit()}
        style={[button, { opacity: busy || !phone.trim() ? 0.6 : 1 }]}
      >
        <T weight="bold" style={{ color: "white" }}>
          {busy ? "Đang mở sổ…" : current ? "Đổi số" : "Vào sổ"}
        </T>
      </Pressable>
      {!data ? (
        <>
          <T style={{ color: A.muted, fontSize: 13 }}>
            Sổ tạm chỉ gắn với phiên trên máy này, không tự đồng bộ với tài
            khoản ở máy khác.
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tiếp tục với sổ tạm"
            disabled={busy}
            onPress={() => {
              setBusy(true);
              setError("");
              void (
                cookie ? cookieRequest("temporary", {}) : ensureSession(true)
              )
                .then(refresh)
                .then(onDone)
                .catch((e) =>
                  setError(
                    e instanceof Error ? e.message : "Chưa mở được sổ tạm.",
                  ),
                )
                .finally(() => setBusy(false));
            }}
            style={{
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: A.line,
              borderRadius: 24,
            }}
          >
            <T>Tiếp tục với sổ tạm</T>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}
export function AccountAccess({ required = false }: { required?: boolean }) {
  const { data, error, refresh } = useLedger();
  const agent = useAgent();
  const [importing, setImporting] = useState(false);
  const identity = useSyncExternalStore(
    subscribeIdentity,
    accountIdentity,
    () => null,
  );
  const [open, setOpen] = useState(false);
  if (MOCK) return null;
  if (required)
    return (
      <ScrollView
        contentContainerStyle={{
          padding: 24,
          flexGrow: 1,
          justifyContent: "center",
        }}
      >
        {error === NEED_LOGIN ? (
          <T
            weight="bold"
            style={{ fontSize: 26, lineHeight: 32, marginBottom: 16 }}
          >
            Chào bạn, mở sổ để bắt đầu
          </T>
        ) : error ? (
          <>
            <T
              accessibilityRole="alert"
              style={{ color: A.danger, marginBottom: 12 }}
            >
              {error}
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Thử lại kết nối"
              onPress={() => void refresh()}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <T style={{ color: A.brand }}>Thử lại</T>
            </Pressable>
          </>
        ) : null}
        <LoginContent onDone={() => setOpen(false)} />
      </ScrollView>
    );
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tài khoản và sổ đang dùng"
        onPress={() => setOpen(true)}
        style={{
          minHeight: 44,
          paddingHorizontal: 18,
          justifyContent: "center",
        }}
      >
        <T numberOfLines={1} style={{ fontSize: 12, color: A.muted }}>
          Đang dùng sổ: {data?.shop.name ?? "…"} ·{" "}
          {phoneFromEmail(identity?.email)
            ? `Số ${formatPhone(phoneFromEmail(identity?.email)!)}`
            : identity?.isAnonymous || !identity?.email
              ? "Sổ tạm trên máy này · Bấm để dùng chung sổ"
              : identity.email}
        </T>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            backgroundColor: "rgba(0,0,0,.3)",
            padding: 16,
          }}
        >
          <ScrollView
            style={{
              maxHeight: "90%",
              width: "100%",
              maxWidth: 520,
              alignSelf: "center",
              backgroundColor: A.surface,
              borderRadius: 20,
            }}
            contentContainerStyle={{ padding: 20, gap: 16 }}
          >
            <T weight="bold">Đang dùng sổ: {data?.shop.name}</T>
            <T style={{ color: A.muted }}>
              Nếu số đã có sổ, bạn sẽ mở sổ của số đó; sổ tạm trên máy này không
              tự gộp vào.
            </T>
            <LoginContent onDone={() => setOpen(false)} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Nhập lịch sử cũ trên máy này"
              onPress={() => setImporting(true)}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <T style={{ color: A.brand }}>Nhập lịch sử cũ trên máy này</T>
            </Pressable>
            {importing ? (
              <>
                <T>
                  Lịch sử cũ chưa ghi tài khoản sở hữu. Chỉ nhập nếu đó là hội
                  thoại của bạn; dữ liệu sẽ được lưu vào tài khoản đang mở.
                </T>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đồng ý nhập lịch sử của tôi"
                  disabled={agent.busy}
                  onPress={() =>
                    void agent.importLocalHistory().then(() => {
                      setImporting(false);
                      setOpen(false);
                    })
                  }
                  style={button}
                >
                  <T style={{ color: "white" }}>Đồng ý nhập lịch sử của tôi</T>
                </Pressable>
              </>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng tài khoản"
              onPress={() => setOpen(false)}
              style={{
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T>Đóng</T>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
