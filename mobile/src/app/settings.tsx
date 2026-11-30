import { usePhoneNumber } from "../../components/PhoneSessionGate";
import { supabase } from "../../lib/session";
import { Nav } from "../../components/r3";
import { useState } from "react";
import {
  Page,
  Title,
  Card,
  Field,
  Btn,
  T,
  ErrorNote,
} from "../../components/ui";
import { useLedger } from "../../lib/state";
import { api, MOCK } from "../../lib/client";
import { UpdateShop } from "../../shared/contracts";
export default function Settings() {
  const phoneNumber = usePhoneNumber();
  const { data, refresh, notify } = useLedger();
  const [name, setName] = useState(data?.shop.name ?? "");
  const [bin, setBin] = useState(data?.shop.bankBin ?? "");
  const [account, setAccount] = useState(data?.shop.bankAccount ?? "");
  const [owner, setOwner] = useState(data?.shop.bankAccountName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    const body = UpdateShop.safeParse({
      name,
      bankBin: bin || null,
      bankAccount: account || null,
      bankAccountName: owner || null,
    });
    if (
      !body.success ||
      Boolean(bin) !== Boolean(account) ||
      Boolean(account) !== Boolean(owner)
    ) {
      setError(
        "Bạn nhập tên tiệm và đủ ba trường ngân hàng, hoặc để trống cả ba. Mã BIN gồm 6 số.",
      );
      return;
    }
    setBusy(true);
    try {
      await api.updateShop(body.data);
      await refresh();
      notify("Đã lưu thông tin cửa hàng.");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title="Thông tin cửa hàng" />
      {!MOCK && <Card>
        <T weight="bold">Số điện thoại · {phoneNumber}</T>
        <T>Dùng cùng số điện thoại trên máy tính để mở sổ này.</T>
        <Btn tone="outline" disabled={busy} onPress={async () => {
          setBusy(true);
          try {
            const result = await supabase().auth.signOut({ scope: "local" });
            if (result.error) throw result.error;
          } catch { setError("Chưa đăng xuất được. Bạn thử lại nhé."); }
          finally { setBusy(false); }
        }}>Đăng xuất</Btn>
      </Card>}
      <Card>
        <Field
          label="Tên cửa hàng"
          editable={data?.me.role === "owner"}
          value={name}
          onChangeText={setName}
          maxLength={60}
        />
        <Field
          label="Mã ngân hàng (BIN)"
          editable={data?.me.role === "owner"}
          value={bin}
          onChangeText={setBin}
          keyboardType="numeric"
          maxLength={6}
          placeholder="Ví dụ 970422 (MB)"
        />
        <Field
          label="Số tài khoản"
          editable={data?.me.role === "owner"}
          value={account}
          onChangeText={setAccount}
          maxLength={19}
        />
        <Field
          label="Tên chủ tài khoản"
          editable={data?.me.role === "owner"}
          value={owner}
          onChangeText={setOwner}
          maxLength={50}
        />
        <ErrorNote text={error} />
        {data?.me.role === "owner" && (
          <Btn onPress={() => void save()} disabled={busy}>
            {busy ? "Đang lưu…" : "Lưu thông tin"}
          </Btn>
        )}
        <T>
          Sổ gắn với phiên riêng trên thiết bị này. Giữ ứng dụng và dữ liệu để
          tiếp tục truy cập sổ.
        </T>
      </Card>
      <Nav label="Người dùng chung" path="/family" />
    </Page>
  );
}
