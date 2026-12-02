import { beforeEach, expect, it, vi } from "vitest";
import { audioForm, MAX_AUDIO_BYTES } from "./audio-upload";
import { imageForm } from "./image-upload";
const device = vi.hoisted(() => ({
  OS: "ios",
  size: 12,
  exists: true,
  deleted: vi.fn(),
}));
vi.mock("react-native", () => ({ Platform: device }));
vi.mock("expo-file-system", () => ({
  File: class extends Blob {
    exists = device.exists;
    constructor(uri: string) {
      super(["x".repeat(device.size)], {
        type: uri.endsWith("jpg") ? "image/jpeg" : "audio/mp4",
      });
    }
    delete() {
      device.deleted();
    }
  },
}));
vi.mock("expo-image-picker", () => ({}));
vi.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      resize: vi.fn(),
      release: vi.fn(),
      renderAsync: async () => ({
        width: 2200,
        height: 3000,
        release: vi.fn(),
        saveAsync: async () => ({ uri: "file:///page.jpg" }),
      }),
    }),
  },
}));
beforeEach(() => {
  device.OS = "ios";
  device.size = 12;
  device.exists = true;
  vi.clearAllMocks();
});
it("serializes native audio as Blob bytes with filename and MIME", async () => {
  const form = await audioForm("file:///recording.m4a");
  const file = form.get("audio") as File;
  expect(file).toBeInstanceOf(Blob);
  expect(file.name).toBe("ghi-am.m4a");
  expect(file.type).toBe("audio/mp4");
  const wire = await new Response(form).text();
  expect(wire).toContain("xxxxxxxxxxxx");
  expect(wire).not.toContain("[object Object]");
});
it("keeps native JPEG available until request cleanup", async () => {
  const result = await imageForm({
    uri: "file:///original.jpg",
    width: 2200,
    height: 3000,
  });
  const file = result.form.get("image") as File;
  expect(file.name).toBe("trang-so.jpg");
  expect(file.type).toBe("image/jpeg");
  expect(await file.text()).toBe("xxxxxxxxxxxx");
  expect(device.deleted).not.toHaveBeenCalled();
  result.dispose();
  expect(device.deleted).toHaveBeenCalledOnce();
});
it("rejects missing, empty and oversized audio", async () => {
  device.exists = false;
  await expect(audioForm("file:///missing.m4a")).rejects.toThrow(
    "Bản ghi trống",
  );
  device.exists = true;
  device.size = 0;
  await expect(audioForm("file:///empty.m4a")).rejects.toThrow("Bản ghi trống");
  device.size = MAX_AUDIO_BYTES + 1;
  await expect(audioForm("file:///large.m4a")).rejects.toThrow("4 MB");
});
it("retains web blob upload", async () => {
  device.OS = "web";
  const uri = URL.createObjectURL(
    new Blob(["web audio"], { type: "audio/webm" }),
  );
  try {
    const file = (await audioForm(uri)).get("audio") as File;
    expect(file.name).toBe("voice.webm");
    expect(await file.text()).toBe("web audio");
  } finally {
    URL.revokeObjectURL(uri);
  }
});
