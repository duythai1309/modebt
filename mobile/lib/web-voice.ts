/** Browsers do not consistently expose recorder metering. Decorative only. */
export function webVoiceLevel(tick: number) {
  return 0.35 + 0.16 * Math.sin(tick * 1.7);
}
export function webMicError(userAgent: string) {
  const browser =
    /safari/i.test(userAgent) && !/chrome|crios|android/i.test(userAgent)
      ? "Safari"
      : "Trình duyệt";
  return `${browser} chưa cho dùng micrô. Cho phép micrô trong cài đặt trang web rồi thử lại, hoặc nhập bằng tay. Trang cần mở bằng HTTPS.`;
}

export const VOICE_SAMPLE_RATE = 16000;
export const VOICE_BIT_RATE = 32000;
export function voiceMime(supported: (mime: string) => boolean) {
  return ["audio/webm;codecs=opus", "audio/mp4"].find(supported);
}
/** Own the web recorder so constraints are not discarded by Expo's web adapter. */
export class WebVoiceRecorder {
  private stream?: MediaStream;
  private output?: MediaStream;
  private context?: AudioContext;
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private uri?: string;
  private finishing?: Promise<string>;
  private deadline?: ReturnType<typeof setTimeout>;
  async begin(signal: AbortSignal) {
    await this.release();
    this.uri = undefined;
    this.finishing = undefined;
    this.chunks = [];
    if (signal.aborted) return false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: { ideal: VOICE_SAMPLE_RATE },
          channelCount: { ideal: 1 },
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      this.stream = stream;
      if (signal.aborted) {
        await this.release();
        return false;
      }
      let input = stream;
      try {
        const ctx = new AudioContext({ sampleRate: VOICE_SAMPLE_RATE });
        this.context = ctx;
        const source = ctx.createMediaStreamSource(stream),
          output = ctx.createMediaStreamDestination();
        output.channelCount = 1;
        source.connect(output);
        this.output = output.stream;
        await ctx.resume();
        input = output.stream;
      } catch {
        await this.context?.close().catch(() => {});
        this.context = undefined;
      }
      if (signal.aborted) {
        await this.release();
        return false;
      }
      const mimeType = voiceMime((mime) => MediaRecorder.isTypeSupported(mime));
      this.recorder = new MediaRecorder(input, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: VOICE_BIT_RATE,
      });
      this.recorder.addEventListener("dataavailable", (e) => {
        if (e.data.size) this.chunks.push(e.data);
      });
      this.recorder.start();
      this.deadline = setTimeout(() => {
        void this.finish().catch(() => {});
      }, 60000);
      return true;
    } catch (error) {
      await this.release();
      if (
        error instanceof DOMException &&
        ["NotAllowedError", "SecurityError"].includes(error.name)
      )
        throw new Error(webMicError(navigator.userAgent));
      throw new Error(
        "Chưa mở được ghi âm. Bạn thử lại hoặc nhập bằng tay nhé.",
      );
    }
  }
  finish(): Promise<string> {
    clearTimeout(this.deadline);
    this.deadline = undefined;
    if (this.finishing) return this.finishing;
    if (this.uri) return Promise.resolve(this.uri);
    const recorder = this.recorder;
    if (!recorder || recorder.state === "inactive")
      return Promise.reject(new Error("Chưa có bản ghi. Bạn thử nói lại nhé."));
    this.finishing = new Promise<string>((resolve, reject) => {
      recorder.addEventListener(
        "stop",
        () => {
          const blob = new Blob(this.chunks, {
            type: recorder.mimeType || this.chunks[0]?.type || "audio/webm",
          });
          if (!blob.size)
            return reject(new Error("Bản ghi trống. Bạn thử nói lại nhé."));
          this.uri = URL.createObjectURL(blob);
          resolve(this.uri);
        },
        { once: true },
      );
      recorder.addEventListener(
        "error",
        () => reject(new Error("Chưa đọc được bản ghi. Bạn thử lại nhé.")),
        { once: true },
      );
      recorder.stop();
    });
    return this.finishing;
  }
  async release() {
    clearTimeout(this.deadline);
    this.deadline = undefined;
    if (this.recorder && this.recorder.state !== "inactive")
      this.recorder.stop();
    this.recorder = undefined;
    this.output?.getTracks().forEach((t) => t.stop());
    this.output = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    const ctx = this.context;
    this.context = undefined;
    if (ctx) await ctx.close().catch(() => {});
  }
}
