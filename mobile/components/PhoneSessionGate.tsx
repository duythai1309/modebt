import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";
import type { Session } from "@supabase/supabase-js";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API_URL, MOCK } from "../lib/client";
import { supabase } from "../lib/session";
import { loginWithPhone } from "../lib/phone-login";
import { Logo } from "./Logo";
import { Btn, C, Card, ErrorNote, Field, T } from "./ui";

const PhoneAccount = createContext<string | null>(null);
export function usePhoneNumber() {
  return useContext(PhoneAccount);
}

export function PhoneSessionGate({ children }: { children: ReactNode }) {
  if (MOCK) return children;
  return <PhoneSession>{children}</PhoneSession>;
}
function PhoneSession({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let receivedEvent = false;
    void Promise.resolve().then(async () => {
      if (!active) return;
      const auth = supabase().auth;
      const { data } = auth.onAuthStateChange((_event, value) => {
        receivedEvent = true;
        if (active) {
          setSession(value);
          setReady(true);
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
      const result = await auth.getSession();
      if (!active || receivedEvent) return;
      if (result.error) throw result.error;
      setSession(result.data.session);
      setReady(true);
    }).catch(() => {
      if (active) {
        setError("Chưa kết nối được dịch vụ đăng nhập.");
        setReady(true);
      }
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);
  if (session?.user.user_metadata.modebt_phone && !session.user.is_anonymous)
    return (
      <PhoneAccount.Provider
        key={session.user.id}
        value={session.user.user_metadata.modebt_phone}
      >
        <View style={{ flex: 1 }}>{children}</View>
      </PhoneAccount.Provider>
    );
  async function submit() {
    if (busy || !phone.trim()) return;
    setBusy(true);
    setError("");
    try {
      await loginWithPhone(phone, API_URL);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa đăng nhập được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: C.bg }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 20,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          width: "100%",
          maxWidth: 460,
          alignSelf: "center",
          gap: 24,
        }}
      >
        <Logo />
        {!ready ? (
          <ActivityIndicator color={C.brand} />
        ) : (
          <Card>
            <T weight="heavy" style={{ fontSize: 28, lineHeight: 36 }}>
              Một số điện thoại, một cuốn sổ
            </T>
            <T>Dùng cùng số trên điện thoại và máy tính để mở cùng sổ cửa hàng.</T>
            <Field
              label="Số điện thoại"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              placeholder="090 123 4567"
              maxLength={24}
              editable={!busy}
              onSubmitEditing={() => void submit()}
            />
            <T style={{ color: C.muted }}>Nhập số Việt Nam dạng 09… hoặc +84…</T>
            <ErrorNote text={error} />
            <Btn disabled={busy || !phone.trim()} onPress={() => void submit()}>
              {busy ? "Đang mở sổ…" : "Mở sổ của tôi"}
            </Btn>
            <T style={{ color: C.muted }}>
              Ai biết số điện thoại này đều có thể mở sổ. Hãy cân nhắc khi dùng dữ liệu thật.
            </T>
            {session?.user.is_anonymous && (
              <T>
                Sổ hiện tại sẽ được giữ khi gắn với số mới. Nếu số đã có sổ,
                ứng dụng sẽ mở sổ của số đó.
              </T>
            )}
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
