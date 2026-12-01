export type VoiceCommandState = "idle" | "listening" | "transcribing" | "error";
export function voiceLevel(db: number | undefined): number {
  return typeof db === "number" && Number.isFinite(db)
    ? Math.max(0, Math.min(1, (db + 60) / 60))
    : 0;
}
type Dependencies = {
  begin(signal: AbortSignal): Promise<boolean>;
  finish(): Promise<string>;
  transcribe(uri: string, signal: AbortSignal): Promise<string>;
  discard(uri: string): void;
  release(): Promise<unknown>;
};
export class VoiceCommand {
  private state: VoiceCommandState = "idle";
  private listeners = new Set<() => void>();
  private generation = 0;
  private live = true;
  private recording = false;
  private abort?: AbortController;
  private starting?: Promise<void>;
  private stopping?: Promise<string>;
  private cleanup: Promise<unknown> = Promise.resolve();
  private lastText: string | null = null;
  constructor(private deps: Dependencies) {}
  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private publish(state: VoiceCommandState) {
    if (this.live) {
      this.state = state;
      this.listeners.forEach((fn) => fn());
    }
  }
  activate() {
    this.live = true;
  }
  start = (): Promise<void> => {
    if (this.starting) return this.starting;
    if (this.state === "listening") return Promise.resolve();
    if (this.stopping)
      return Promise.reject(
        new Error("Đang chuyển lời nói thành chữ. Bạn chờ một chút nhé."),
      );
    if (!this.live) return Promise.reject(new Error("Màn ghi âm đã đóng."));
    const gen = this.generation;
    const abort = new AbortController();
    this.abort = abort;
    this.lastText = null;
    const task = (async () => {
      try {
        await this.cleanup;
        if (gen !== this.generation) throw new Error("Đã hủy lần ghi này.");
        if (!(await this.deps.begin(abort.signal)) || gen !== this.generation)
          throw new Error("Đã hủy lần ghi này.");
        this.recording = true;
        this.publish("listening");
      } catch (e) {
        if (gen === this.generation) {
          this.publish("error");
          await this.deps.release().catch(() => {});
        }
        throw new Error(
          e instanceof Error
            ? e.message
            : "Chưa mở được micrô. Bạn thử lại nhé.",
        );
      } finally {
        if (gen === this.generation) this.starting = undefined;
      }
    })();
    this.starting = task;
    return task;
  };
  stop = (): Promise<string> => {
    if (this.stopping) return this.stopping;
    if (this.state === "idle" && this.lastText !== null)
      return Promise.resolve(this.lastText);
    if (!this.starting && this.state !== "listening")
      return Promise.reject(new Error("Bạn bấm micrô và nói trước nhé."));
    const gen = this.generation;
    const task = (async () => {
      let uri: string | null = null;
      try {
        if (this.starting) await this.starting;
        if (gen !== this.generation || !this.recording)
          throw new Error("Đã hủy lần ghi này.");
        this.publish("transcribing");
        uri = await this.deps.finish();
        this.recording = false;
        if (gen !== this.generation) throw new Error("Đã hủy lần ghi này.");
        const text = (
          await this.deps.transcribe(uri, this.abort!.signal)
        ).trim();
        if (gen !== this.generation) throw new Error("Đã hủy lần ghi này.");
        if (!text)
          throw new Error("Chưa nghe rõ. Bạn nói lại hoặc nhập bằng tay nhé.");
        this.lastText = text;
        await this.deps.release();
        if (gen === this.generation) this.publish("idle");
        return text;
      } catch (e) {
        if (gen === this.generation) this.publish("error");
        if (gen === this.generation) await this.deps.release().catch(() => {});
        throw new Error(
          e instanceof Error
            ? e.message
            : "Chưa chuyển được lời nói thành chữ. Bạn thử lại nhé.",
        );
      } finally {
        if (uri) this.deps.discard(uri);
        if (gen === this.generation) {
          this.stopping = undefined;
          this.recording = false;
        }
      }
    })();
    this.stopping = task;
    return task;
  };
  close() {
    this.generation++;
    this.abort?.abort();
    this.live = false;
    this.lastText = null;
    const stop = this.recording
      ? this.deps
          .finish()
          .then((uri) => this.deps.discard(uri))
          .catch(() => {})
      : Promise.resolve();
    this.recording = false;
    this.starting = undefined;
    this.stopping = undefined;
    this.cleanup = stop.then(() => this.deps.release()).catch(() => {});
  }
  interrupt() {
    this.close();
    this.live = true;
    this.publish("error");
  }
}
