import { randomUUID } from "expo-crypto";
import { historyActions, mergeHistory, durableHistory } from "./history";
import {
  ConfirmAction,
  type AgentRequest,
  type AgentHistory,
  type HistoryTurn,
  type AgentResponse,
  type AgentImageEvent,
  type ConfirmResult,
  type ProposedAction,
} from "../shared/contracts";
import { validDate } from "./calendar";
export type AgentTurn =
  | {
      id: string;
      role: "user";
      text: string;
      source: "text" | "voice" | "image";
      image?: string;
      createdAt?: string;
    }
  | {
      id: string;
      role: "assistant";
      response: AgentResponse;
      imageStage?: "draft";
      createdAt?: string;
    };
export type ActionState = {
  status:
    | "pending"
    | "confirming"
    | "done"
    | "cancelled"
    | "error"
    | "expired"
    | "unavailable";
  result?: ConfirmResult;
  error?: string;
  edits: ConfirmAction;
};
export type AgentSnapshot = {
  turns: AgentTurn[];
  busy: boolean;
  error: string | null;
  actions: Record<string, ActionState>;
};
type Dependencies = {
  storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<unknown>;
    getAllKeys?(): Promise<readonly string[]>;
  };
  key: string;
  legacyPrefix?: string;
  ready?: () => boolean;
  canWrite(): boolean;
  refresh(): Promise<unknown>;
  share(result: NonNullable<ConfirmResult["reminder"]>): Promise<unknown>;
  agent(req: AgentRequest, signal?: AbortSignal): Promise<AgentResponse>;
  agentImage?(
    form: FormData,
    signal?: AbortSignal,
    onEvent?: (event: AgentImageEvent) => void,
  ): Promise<AgentResponse>;
  pickImage?(source: "camera" | "library"): Promise<string | null>;
  prepareImage?(uri: string): Promise<{ form: FormData; dispose(): void }>;
  confirmAction(id: string, body: ConfirmAction): Promise<ConfirmResult>;
  cancelAction(id: string): Promise<unknown>;
  voidEntry(id: string, body: { reason: string }): Promise<unknown>;
  now?: () => number;
  getHistory?(options?: {
    before?: string;
    actionIds?: string[];
  }): Promise<AgentHistory>;
  appendHistory?(body: { turns: HistoryTurn[] }): Promise<{ ok: true }>;
};
export const agentStorageKey = (
  shop: string,
  _date?: string,
  userId?: string,
) => `modebt:agent:${shop}${userId ? `:user:${userId}` : ""}`;
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Chưa xử lý được. Bạn thử lại nhé.";
export function initialAction(a: ProposedAction): ActionState {
  const edits: ConfirmAction = {};
  if (a.entry) {
    edits.amount = a.entry.amount;
    edits.dueDate = a.entry.dueDate;
    if (!a.candidates.length && a.entry.partyId)
      edits.partyId = a.entry.partyId;
    else if (!a.candidates.length && !a.entry.partyId) {
      edits.partyId = null;
      edits.createParty = true;
    }
  }
  if (a.promise) {
    edits.amount = a.promise.amount;
    edits.dueDate = a.promise.dueDate;
    if (!a.candidates.length) edits.partyId = a.promise.customerId;
  }
  if (a.reminder) {
    edits.message = a.reminder.message;
    if (!a.candidates.length) edits.partyId = a.reminder.customerId;
  }
  return { status: "pending", edits };
}
export function validateAgentEdits(
  a: ProposedAction,
  raw: ConfirmAction,
): ConfirmAction {
  const value = ConfirmAction.safeParse(raw);
  if (!value.success)
    throw new Error(
      "Bạn kiểm tra lại số tiền, ngày và nội dung trước khi xác nhận.",
    );
  const e = value.data;
  if (e.dueDate && !validDate(e.dueDate))
    throw new Error("Ngày chưa hợp lệ. Bạn dùng YYYY-MM-DD nhé.");
  if ((a.entry?.kind === "purchase" || a.promise) && !e.dueDate)
    throw new Error("Bạn chọn ngày hẹn trả trước khi xác nhận.");
  if (a.entry) {
    const role = ["purchase", "payout"].includes(a.entry.kind)
      ? "supplier"
      : "customer";
    if (a.entry.role !== role)
      throw new Error("Loại khoản chưa đúng vai trò đối tác.");
    if (!e.createParty && !e.partyId)
      throw new Error(
        "Bạn chọn đúng đối tác hoặc chọn tạo mới trước khi xác nhận.",
      );
    if (e.createParty && e.partyId)
      throw new Error("Chọn đối tác có sẵn hoặc tạo mới, không chọn cả hai.");
    if (
      a.candidates.length &&
      !e.createParty &&
      !a.candidates.some((c) => c.partyId === e.partyId && c.role === role)
    )
      throw new Error("Đối tác chưa đúng danh sách hoặc vai trò.");
    if (
      !a.candidates.length &&
      a.entry.partyId &&
      e.partyId &&
      e.partyId !== a.entry.partyId
    )
      throw new Error("Đối tác đã thay đổi. Bạn gửi lại yêu cầu nhé.");
  }
  if (
    !a.entry &&
    a.candidates.length &&
    !e.createParty &&
    !a.candidates.some((c) => c.partyId === e.partyId && c.role === "customer")
  )
    throw new Error("Bạn chọn đúng khách trước khi xác nhận.");
  if (a.reminder && !e.message?.trim())
    throw new Error("Bạn nhập nội dung lời nhắc trước khi chia sẻ.");
  return e;
}
// A remounted provider must wait for the previous instance's queued writes.
const storedWrites = new Map<string, Promise<unknown>>();
export class AgentSession {
  private snapshot: AgentSnapshot = {
    turns: [],
    busy: false,
    error: null,
    actions: {},
  };
  private listeners = new Set<() => void>();
  private loaded = false;
  private loading?: Promise<boolean>;
  private generation = 0;
  private request?: AbortController;
  private writes: Promise<unknown> = Promise.resolve();
  private flights = new Map<string, Promise<void>>();
  private sequence = 0;
  private remoteIds = new Set<string>();
  private syncing?: Promise<void>;
  /** "Trò chuyện mới" mark (ms): turns created at or before it belong to an older conversation. */
  private since = 0;
  /** Reset mark not yet stored on the server (kept until an append succeeds). */
  private mark?: HistoryTurn;
  constructor(private deps: Dependencies) {}
  getSnapshot = () => this.snapshot;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private publish(patch: Partial<AgentSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  private proposal(id: string) {
    return this.snapshot.turns
      .flatMap((t) => (t.role === "assistant" ? t.response.actions : []))
      .find((a) => a.id === id);
  }
  actionState = (id: string): ActionState =>
    this.snapshot.actions[id] ?? { status: "pending", edits: {} };
  private action(id: string, patch: Partial<ActionState>) {
    this.publish({
      actions: {
        ...this.snapshot.actions,
        [id]: { ...this.actionState(id), ...patch },
      },
    });
  }
  async load(): Promise<boolean> {
    if (this.loaded) return true;
    if (this.loading) return this.loading;
    const gen = this.generation;
    this.publish({ busy: true });
    this.loading = (async () => {
      try {
        await (storedWrites.get(this.deps.key) ?? this.writes);
        const raw = await this.deps.storage.getItem(this.deps.key);
        if (gen !== this.generation) return false;
        let turns: AgentTurn[] = [],
          actions: Record<string, ActionState> = {};
        if (raw) {
          try {
            const data = JSON.parse(raw);
            if (typeof data.since === "number" && data.since > 0)
              this.since = data.since;
            turns = Array.isArray(data.turns)
              ? data.turns
                  .filter(
                    (t: AgentTurn) =>
                      t &&
                      typeof t.id === "string" &&
                      (t.role === "user"
                        ? typeof t.text === "string" &&
                          ["text", "voice", "image"].includes(t.source)
                        : t.role === "assistant" &&
                          typeof t.response?.reply === "string" &&
                          Array.isArray(t.response.actions) &&
                          Array.isArray(t.response.cards)),
                  )
                  .slice(-100)
              : [];
            for (const a of turns.flatMap((t) =>
              t.role === "assistant" ? t.response.actions : [],
            )) {
              const saved = data.actions?.[a.id];
              const edits = ConfirmAction.safeParse(saved?.edits);
              const status = ["pending", "done", "cancelled", "error"].includes(
                saved?.status,
              )
                ? (saved.status as ActionState["status"])
                : "pending";
              const result =
                saved?.result?.actionId === a.id &&
                saved.result.kind === a.kind &&
                typeof saved.result.summary === "string"
                  ? (saved.result as ConfirmResult)
                  : undefined;
              actions[a.id] = {
                ...initialAction(a),
                status,
                ...(edits.success ? { edits: edits.data } : {}),
                ...(result ? { result } : {}),
              };
              if (
                !result &&
                status !== "cancelled" &&
                Date.parse(a.expiresAt) <= (this.deps.now?.() ?? Date.now())
              )
                actions[a.id] = {
                  ...actions[a.id],
                  status: "error",
                  error: "Đề xuất đã hết hạn. Bạn gửi lại yêu cầu nhé.",
                };
            }
          } catch {
            turns = [];
            actions = {};
          }
        }
        this.loaded = true;
        this.publish({ turns, actions, busy: false, error: null });
        if (this.deps.getHistory) await this.syncHistory();
        return true;
      } catch {
        if (gen === this.generation)
          this.publish({
            busy: false,
            error: "Chưa đọc được hội thoại đã lưu. Bạn thử gửi lại nhé.",
          });
        return false;
      } finally {
        if (gen === this.generation) this.loading = undefined;
      }
    })();
    return this.loading;
  }
  importLocalHistory = async () => {
    if (!this.deps.legacyPrefix || !this.deps.storage.getAllKeys) return;
    if (this.snapshot.busy) return;
    this.publish({ busy: true });
    try {
      const prefix = this.deps.legacyPrefix,
        keys = (await this.deps.storage.getAllKeys()).filter(
          (k) =>
            k === prefix ||
            (k.startsWith(prefix + ":") &&
              /^\d{4}-\d{2}-\d{2}$/.test(k.slice(prefix.length + 1))),
        );
      let imported: HistoryTurn[] = [];
      for (const key of keys) {
        const raw = await this.deps.storage.getItem(key);
        if (!raw) continue;
        try {
          const value = JSON.parse(raw);
          if (Array.isArray(value.turns))
            imported.push(
              ...value.turns
                .filter(
                  (t: HistoryTurn) =>
                    t &&
                    typeof t.id === "string" &&
                    (t.role === "user"
                      ? typeof t.text === "string"
                      : t.role === "assistant" &&
                        typeof t.response?.reply === "string" &&
                        Array.isArray(t.response.actions) &&
                        Array.isArray(t.response.cards)),
                )
                .map((t: HistoryTurn) => ({
                  ...t,
                  createdAt:
                    t.createdAt ??
                    (key.slice(prefix.length + 1).match(/^\d{4}-\d{2}-\d{2}$/)
                      ? key.slice(prefix.length + 1) + "T12:00:00+07:00"
                      : new Date(
                          this.deps.now?.() ?? Date.now(),
                        ).toISOString()),
                })),
            );
        } catch {
          /* Keep malformed legacy files intact. */
        }
      }
      this.publish({
        turns: mergeHistory(
          this.snapshot.turns,
          durableHistory(imported),
        ) as AgentTurn[],
      });
      this.persist();
      await this.writes;
    } finally {
      this.publish({ busy: false });
    }
    await this.syncHistory();
  };
  syncHistory = (): Promise<void> => {
    if (!this.deps.getHistory) return Promise.resolve();
    if (this.syncing) return this.syncing;
    if (this.snapshot.busy) return Promise.resolve();
    const gen = this.generation;
    // Background sync (load, tab focus): never flips `busy`, so the thinking UI stays hidden.
    let syncing: Promise<void> | undefined;
    syncing = (async () => {
      try {
        await this.writes;
        const ids = historyActions(this.snapshot.turns)
          .map((a) => a.id)
          .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
          .slice(0, 100);
        const remote = await this.deps.getHistory!({ actionIds: ids });
        if (gen !== this.generation) return;
        remote.turns.forEach((t) => this.remoteIds.add(t.id));
        // The newest "Trò chuyện mới" (from any device) hides everything before it.
        for (const t of remote.turns)
          if (isResetMark(t)) this.since = Math.max(this.since, stamp(t));
        const turns = this.current(
          mergeHistory(this.snapshot.turns, remote.turns) as AgentTurn[],
        );
        const actions = { ...this.snapshot.actions };
        for (const a of historyActions(turns)) {
          const truth = remote.actions[a.id] ?? {
            status: "unavailable" as const,
          };
          actions[a.id] = {
            ...initialAction(a),
            ...actions[a.id],
            ...truth,
            result: truth.result,
            ...(truth.status === "expired"
              ? { error: "Đề xuất đã hết hạn. Bạn gửi lại yêu cầu nhé." }
              : truth.status === "unavailable"
                ? { error: "Chưa đối chiếu được đề xuất. Bạn tải lại nhé." }
                : { error: undefined }),
          };
        }
        this.publish({ turns, actions, error: null });
        this.persist();
        await this.writes;
      } catch {
        if (gen === this.generation) {
          const actions = { ...this.snapshot.actions };
          for (const a of historyActions(this.snapshot.turns))
            if (
              !["done", "cancelled", "expired"].includes(actions[a.id]?.status)
            )
              actions[a.id] = {
                ...initialAction(a),
                status: "unavailable",
                error: "Chưa đối chiếu được với máy chủ.",
              };
          this.publish({
            actions,
            error:
              "Chưa kết nối được lịch sử. Bản lưu trên máy vẫn còn; bạn thử lại nhé.",
          });
        }
      } finally {
        if (this.syncing === syncing) this.syncing = undefined;
      }
    })();
    this.syncing = syncing;
    return syncing!;
  };
  /** Turns of the current conversation only (after the last "Trò chuyện mới"), no marks. */
  private current(turns: AgentTurn[]) {
    return this.since
      ? turns.filter((t) => !isResetMark(t) && stamp(t) >= this.since)
      : turns.filter((t) => !isResetMark(t));
  }
  private persist() {
    const mark = this.mark;
    const durable = this.snapshot.turns.filter(
      (t) =>
        t.role !== "assistant" ||
        (t.imageStage !== "draft" &&
          !t.response.actions.some((a) => a.draft) &&
          !t.response.cards.some(
            (c) => c.type === "document" && c.doc.pending?.length,
          )),
    );
    const durableIds = new Set(
      durable.flatMap((t) =>
        t.role === "assistant" ? t.response.actions.map((a) => a.id) : [],
      ),
    );
    const raw = JSON.stringify({
      since: this.since || undefined,
      // Picker data URLs may exceed localStorage quotas; blob/cache URIs are not
      // durable across reloads. Keep the preview in memory, persist the conversation.
      turns: durable.map((t) =>
        t.role === "user" && t.image ? { ...t, image: undefined } : t,
      ),
      actions: Object.fromEntries(
        Object.entries(this.snapshot.actions).filter(([id]) =>
          durableIds.has(id),
        ),
      ),
    });
    const gen = this.generation;
    this.writes = (storedWrites.get(this.deps.key) ?? this.writes)
      .catch(() => {})
      .then(async () => {
        await this.deps.storage.setItem(this.deps.key, raw);
        if (this.deps.appendHistory && gen === this.generation) {
          const missing = durableHistory(durable).filter(
            (t) => !this.remoteIds.has(t.id),
          );
          if (mark && !this.remoteIds.has(mark.id)) missing.unshift(mark);
          for (let i = 0; i < missing.length; i += 50) {
            const batch = missing.slice(i, i + 50);
            await this.deps.appendHistory({ turns: batch });
            batch.forEach((t) => this.remoteIds.add(t.id));
          }
          if (mark && this.mark === mark) this.mark = undefined;
        } else if (this.deps.appendHistory && mark) {
          await this.deps.appendHistory({ turns: [mark] });
          this.remoteIds.add(mark.id);
          if (this.mark === mark) this.mark = undefined;
        }
      })
      .catch(() => {
        if (gen === this.generation)
          this.publish({
            error:
              "Chưa đồng bộ được hội thoại. Bản trên máy vẫn được giữ; bạn thử tải lại khi có mạng nhé.",
          });
      });
    const writing = this.writes;
    storedWrites.set(this.deps.key, writing);
    void writing.finally(() => {
      if (storedWrites.get(this.deps.key) === writing)
        storedWrites.delete(this.deps.key);
    });
  }
  send = (input: string, source: "text" | "voice" = "text"): Promise<void> =>
    this.sendRequest(input, source);
  pickImage = async (source: "camera" | "library"): Promise<string | null> => {
    const gen = this.generation;
    try {
      if (!this.deps.pickImage) throw new Error("Chưa mở được thư viện ảnh.");
      const uri = await this.deps.pickImage(source);
      return gen === this.generation ? uri : null;
    } catch (error) {
      if (gen === this.generation) this.publish({ error: message(error) });
      return null;
    }
  };
  sendImage = (
    uri: string,
    text = "Đọc chứng từ trong ảnh và chuẩn bị thao tác để tôi kiểm tra.",
  ): Promise<void> => {
    if (!uri.trim()) {
      this.publish({ error: "Bạn chọn ảnh trước nhé." });
      return Promise.resolve();
    }
    return this.sendRequest(
      text.trim() || "Đọc chứng từ trong ảnh.",
      "image",
      uri,
    );
  };
  private sendRequest = async (
    input: string,
    source: "text" | "voice" | "image",
    image?: string,
  ): Promise<void> => {
    if (this.deps.ready && !this.deps.ready()) {
      this.publish({ error: "Đang mở sổ. Bạn thử lại sau một chút nhé." });
      return;
    }
    const text = input.trim();
    if (!text || text.length > 1000) {
      this.publish({
        error: "Bạn nói hoặc gõ nội dung từ 1 đến 1.000 ký tự nhé.",
      });
      return;
    }
    if (this.snapshot.busy || !(await this.load()) || this.snapshot.busy)
      return;
    const gen = this.generation;
    const turns: AgentTurn[] = [
      ...this.snapshot.turns,
      {
        id: `user-${randomUUID()}`,
        createdAt: new Date(this.deps.now?.() ?? Date.now()).toISOString(),
        role: "user",
        text,
        source,
        ...(image ? { image } : {}),
      },
    ].slice(-100) as AgentTurn[];
    this.publish({ turns, busy: true, error: null });
    this.persist();
    const abort = new AbortController();
    this.request = abort;
    const assistantId = `assistant-${randomUUID()}`;
    let upload: { form: FormData; dispose(): void } | undefined;
    try {
      const messages = turns.slice(-20).map((t) => ({
        role: t.role,
        text: (t.role === "user" ? t.text : historyText(t.response)).slice(
          0,
          1000,
        ),
      }));
      let response: AgentResponse;
      if (image) {
        if (!this.deps.prepareImage || !this.deps.agentImage)
          throw new Error("Chưa hỗ trợ gửi ảnh trong phiên này.");
        upload = await this.deps.prepareImage(image);
        if (gen !== this.generation || abort.signal.aborted) return;
        upload.form.set("text", text);
        upload.form.set("messages", JSON.stringify(messages));
        response = await this.deps.agentImage(
          upload.form,
          abort.signal,
          (event) => {
            if (
              event.stage !== "draft" ||
              gen !== this.generation ||
              abort.signal.aborted
            )
              return;
            const draft = {
              ...event.response,
              actions: event.response.actions.map((a) => ({
                ...a,
                draft: true,
              })),
            };
            const actions = { ...this.snapshot.actions };
            for (const a of draft.actions) actions[a.id] = initialAction(a);
            this.publish({
              turns: [
                ...turns,
                {
                  id: assistantId,
                  role: "assistant",
                  response: draft,
                  imageStage: "draft",
                },
              ],
              actions,
            });
          },
        );
      } else
        response = await this.deps.agent(
          { messages, source: source === "voice" ? "voice" : "text" },
          abort.signal,
        );
      if (gen !== this.generation) return;
      if (
        !response.reply?.trim() ||
        !Array.isArray(response.actions) ||
        response.actions.length > 3
      )
        throw new Error("Câu trả lời chưa hợp lệ. Bạn thử lại nhé.");
      const next = [
        ...turns,
        {
          id: assistantId,
          role: "assistant" as const,
          response,
          createdAt: new Date(this.deps.now?.() ?? Date.now()).toISOString(),
        },
      ].slice(-100);
      const ids = new Set(
        next.flatMap((t) =>
          t.role === "assistant" ? t.response.actions.map((a) => a.id) : [],
        ),
      );
      const actions = Object.fromEntries(
        Object.entries(this.snapshot.actions).filter(([id]) => ids.has(id)),
      );
      for (const a of response.actions)
        if (!actions[a.id]) actions[a.id] = initialAction(a);
      this.publish({ turns: next, actions });
      this.persist();
      if (this.deps.appendHistory) await this.writes;
    } catch (e) {
      if (gen === this.generation) this.publish({ error: message(e) });
    } finally {
      upload?.dispose();
      if (gen === this.generation) {
        this.request = undefined;
        this.publish({ busy: false });
      }
    }
  };
  edit = (id: string, patch: Partial<ConfirmAction>): void => {
    if (
      !this.proposal(id) ||
      this.proposal(id)?.draft ||
      !!this.actionState(id).result ||
      ["done", "cancelled", "confirming"].includes(this.actionState(id).status)
    )
      return;
    const edits = { ...this.actionState(id).edits, ...patch };
    if (patch.createParty === true) edits.partyId = null;
    if (patch.partyId) edits.createParty = false;
    this.action(id, { status: "pending", error: undefined, edits });
    this.persist();
  };
  private run(
    id: string,
    work: (a: ProposedAction, gen: number) => Promise<void>,
  ): Promise<void> {
    const old = this.flights.get(id);
    if (old) return old;
    if (this.snapshot.busy) return Promise.resolve();
    const a = this.proposal(id);
    if (!a) {
      this.publish({
        error: "Không tìm thấy đề xuất. Bạn gửi lại yêu cầu nhé.",
      });
      return Promise.resolve();
    }
    if (["expired", "unavailable"].includes(this.actionState(id).status)) {
      this.publish({
        error:
          this.actionState(id).error ??
          "Chưa đối chiếu được đề xuất. Bạn tải lại hội thoại nhé.",
      });
      return Promise.resolve();
    }
    if (a.draft) {
      this.publish({ error: "Đợi kiểm tra xong ảnh rồi xác nhận nhé." });
      return Promise.resolve();
    }
    if (!this.deps.canWrite()) {
      this.action(id, {
        status: "error",
        error: "Bạn chỉ có quyền xem sổ, chưa thể xác nhận thao tác này.",
      });
      return Promise.resolve();
    }
    const gen = this.generation;
    this.publish({ busy: true, error: null });
    const p = Promise.resolve()
      .then(() => work(a, gen))
      .catch((e) => {
        if (gen === this.generation) {
          this.action(id, { status: "error", error: message(e) });
          this.persist();
        }
      })
      .finally(() => {
        if (gen === this.generation) {
          this.publish({ busy: false });
          this.flights.delete(id);
        }
      });
    this.flights.set(id, p);
    return p;
  }
  confirm = (id: string): Promise<void> => {
    if (
      this.actionState(id).result ||
      this.actionState(id).status === "cancelled"
    )
      return Promise.resolve();
    return this.run(id, async (a, gen) => {
      if (
        !Number.isFinite(Date.parse(a.expiresAt)) ||
        Date.parse(a.expiresAt) <= (this.deps.now?.() ?? Date.now())
      )
        throw new Error("Đề xuất đã hết hạn. Bạn gửi lại yêu cầu nhé.");
      const edits = validateAgentEdits(a, this.actionState(id).edits);
      this.action(id, { status: "confirming", error: undefined });
      const result = await this.deps.confirmAction(id, edits);
      if (gen !== this.generation) return;
      if (result.actionId !== id || result.kind !== a.kind)
        throw new Error("Kết quả chưa đúng đề xuất. Bạn kiểm tra lại sổ nhé.");
      this.action(id, { status: "done", result, error: undefined });
      this.persist();
      await this.deps.refresh();
      if (gen === this.generation && result.reminder) {
        try {
          await this.deps.share(result.reminder);
        } catch {
          if (gen === this.generation)
            this.action(id, {
              error:
                "Đã soạn lời nhắc nhưng chưa mở được chia sẻ. Bạn có thể dùng nội dung đã soạn.",
            });
        }
      }
    });
  };
  cancel = (id: string): Promise<void> => {
    if (
      this.actionState(id).result ||
      this.actionState(id).status === "cancelled"
    )
      return Promise.resolve();
    return this.run(id, async (_a, gen) => {
      await this.deps.cancelAction(id);
      if (gen === this.generation) {
        this.action(id, { status: "cancelled", error: undefined });
        this.persist();
      }
    });
  };
  undo = (id: string): Promise<void> => {
    const result = this.actionState(id).result;
    if (!result?.undo || this.actionState(id).status === "cancelled")
      return Promise.resolve();
    return this.run(id, async (_a, gen) => {
      await this.deps.voidEntry(result.undo!.entryId, {
        reason: "Hoàn tác từ Modebt AI",
      });
      if (gen !== this.generation) return;
      this.action(id, {
        status: "cancelled",
        result: { ...result, summary: "Đã hoàn tác khoản ghi.", undo: null },
        error: undefined,
      });
      this.persist();
      await this.deps.refresh();
    });
  };
  reset = (): void => {
    this.generation++;
    this.request?.abort();
    this.request = undefined;
    this.loading = undefined;
    this.loaded = true;
    this.flights.clear();
    this.syncing = undefined;
    const now = this.deps.now?.() ?? Date.now();
    this.since = now;
    this.publish({ turns: [], actions: {}, busy: false, error: null });
    // An empty assistant turn marks the new conversation on the server, so other devices and
    // the next visit do not merge the old conversation back in.
    this.mark = {
      id: `reset-${randomUUID()}`,
      role: "assistant",
      createdAt: new Date(now).toISOString(),
      response: {
        reply: "",
        actions: [],
        cards: [],
        toolsUsed: [],
        suggestions: [],
        usedAi: false,
      },
    };
    this.persist();
  };
  dispose() {
    this.generation++;
    this.request?.abort();
    this.request = undefined;
    this.loading = undefined;
    if (this.snapshot.busy) this.publish({ busy: false });
  }
}

/** What an earlier AI turn showed, as text for the next request: the reply plus the proposals
 * and any document read by OCR, so "ghi luôn hoá đơn đó" after a photo or voice turn has context. */
export function historyText(r: AgentResponse): string {
  const parts = [r.reply];
  for (const c of r.cards)
    if (c.type === "document") {
      const d = c.doc;
      parts.push(
        `[Hoá đơn đã đọc: người bán ${d.seller.name.value ?? "?"}, tổng ${d.total.value ?? "?"}đ` +
          (d.issueDate.value ? `, ngày ${d.issueDate.value}` : "") +
          `, ${d.items.length} dòng hàng]`,
      );
    }
  if (r.actions.length)
    parts.push(
      `[Đề xuất chờ xác nhận: ${r.actions.map((a) => a.title).join("; ")}]`,
    );
  return parts.join("\n");
}

const isResetMark = (t: { id: string }) => t.id.startsWith("reset-");
const stamp = (t: { createdAt?: string }) => Date.parse(t.createdAt ?? "") || 0;
