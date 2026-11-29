import { useCallback, useState } from "react";
import { Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  Field,
  Choice,
  ErrorNote,
  H,
} from "../../components/ui";
import {
  Row,
  Fold,
  Nav,
  useResource,
  ResourceState,
} from "../../components/r3";
import { useLedger } from "../../lib/state";
import { api } from "../../lib/client";
import { formatVnd, labels, day } from "../../lib/format";
import type { Invite, MemberRole } from "../../shared/contracts";
const names = { owner: "Chủ tiệm", editor: "Xem và ghi sổ", viewer: "Chỉ xem" };
export default function Family() {
  const { data, refresh, notify } = useLedger();
  const load = useResource(
    useCallback(async () => {
      const membership = await api.getMembers();
      const parties = [...(data?.customers ?? []), ...(data?.suppliers ?? [])];
      const histories = await Promise.all(
        parties.map((c) => api.getCustomer(c.id)),
      );
      return {
        ...membership,
        history: histories
          .flatMap((d) =>
            d.entries
              .filter((e) => e.createdByLabel && !e.voidedAt)
              .map((e) => ({ ...e, party: d.customer.name })),
          )
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
          .slice(0, 8),
      };
    }, [data]),
  );
  const [label, setLabel] = useState("Máy mới");
  const [role, setRole] = useState<MemberRole>("editor");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);
  async function action(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      load.reload();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa thực hiện được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title="Người dùng chung" />
      <ResourceState
        pending={load.pending}
        error={load.error}
        retry={load.reload}
      />
      <Card>
        <T weight="bold" style={{ fontSize: 20 }}>
          Thiết bị có quyền vào sổ
        </T>
        {load.value?.members.map((m) => (
          <Card key={m.id} style={{ marginTop: 12 }}>
            <Row name={m.label} value={names[m.role]} />
            <T>
              Lần vào gần nhất:{" "}
              {m.lastSeenAt ? day(m.lastSeenAt) : "Chưa ghi nhận"}
            </T>
            {load.value?.me.role === "owner" && m.role !== "owner" && (
              <>
                <Choice
                  label={`Quyền ${m.label}`}
                  value={m.role}
                  options={[
                    { value: "editor", label: "Xem và ghi sổ" },
                    { value: "viewer", label: "Chỉ xem" },
                  ]}
                  onChange={(v) =>
                    void action(() =>
                      api.updateMember(m.id, { role: v as MemberRole }),
                    )
                  }
                />
                {remove === m.id ? (
                  <>
                    <T>Thu hồi quyền vào sổ của {m.label}?</T>
                    <Btn
                      disabled={busy}
                      onPress={() =>
                        void action(async () => {
                          await api.removeMember(m.id);
                          setRemove(null);
                        })
                      }
                    >
                      Xác nhận thu hồi
                    </Btn>
                    <Btn tone="link" onPress={() => setRemove(null)}>
                      Giữ lại
                    </Btn>
                  </>
                ) : (
                  <Btn
                    tone="link"
                    disabled={busy}
                    onPress={() => setRemove(m.id)}
                  >
                    Thu hồi quyền truy cập
                  </Btn>
                )}
              </>
            )}
          </Card>
        ))}
        {load.value?.me.role === "owner" && (
          <Fold label="Mời bằng mã hoặc link">
            <Field
              label="Tên máy được mời"
              value={label}
              onChangeText={setLabel}
              maxLength={40}
            />
            <Choice
              label="Quyền mời"
              value={role}
              options={[
                { value: "editor", label: "Xem và ghi sổ" },
                { value: "viewer", label: "Chỉ xem" },
              ]}
              onChange={(v) => setRole(v as MemberRole)}
            />
            <Btn
              disabled={busy}
              onPress={() =>
                void action(async () =>
                  setInvite(
                    await api.createInvite({
                      label,
                      role: role as "editor" | "viewer",
                    }),
                  ),
                )
              }
            >
              Tạo mã mời
            </Btn>
          </Fold>
        )}
        {invite && (
          <Card style={{ marginTop: 12 }}>
            <T>Mã mời dùng một lần · hết hạn {day(invite.expiresAt)}</T>
            <T
              selectable
              weight="heavy"
              style={{ fontSize: 36, lineHeight: 48, letterSpacing: 5 }}
            >
              {invite.code}
            </T>
            <T selectable>{invite.url}</T>
            <Btn
              tone="outline"
              onPress={() =>
                void Clipboard.setStringAsync(invite.code)
                  .then(() => notify("Đã sao chép mã mời."))
                  .catch(() => setError("Chưa sao chép được."))
              }
            >
              Sao chép mã mời
            </Btn>
            <Btn
              tone="outline"
              onPress={() =>
                void Share.share({
                  message: `Mã vào sổ Modebt: ${invite.code}. ${invite.url}`,
                }).catch(() => setError("Chưa mở được chia sẻ."))
              }
            >
              Chia sẻ lời mời
            </Btn>
          </Card>
        )}
        <ErrorNote text={error} />
      </Card>
      <Nav label="Vào sổ bằng mã mời" path="/join" />
      <H>Lịch sử ghi sổ</H>
      <Card>
        {load.value?.history.map((e) => (
          <Row
            key={e.id}
            name={`${e.createdByLabel} · ${labels[e.kind]} · ${e.party}`}
            value={formatVnd(e.amount)}
          />
        ))}
        {load.value?.history.length === 0 && <T>Chưa có khoản ghi chung.</T>}
      </Card>
    </Page>
  );
}
