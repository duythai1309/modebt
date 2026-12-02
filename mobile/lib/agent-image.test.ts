import { beforeEach, expect, it, vi } from "vitest";
import { agentImageForm, pickAgentImage } from "./agent-image";
const m = vi.hoisted(() => ({
  pick: vi.fn(),
  resize: vi.fn(),
  release: vi.fn(),
  save: vi.fn(),
  render: vi.fn(),
  deleted: vi.fn(),
  size: 16,
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("./image-upload", () => ({ pickImage: m.pick }));
vi.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      resize: m.resize,
      release: m.release,
      renderAsync: m.render,
    }),
  },
}));
vi.mock("expo-file-system", () => ({
  File: class extends Blob {
    exists = true;
    constructor(uri: string) {
      super([new Uint8Array(m.size)], { type: "image/jpeg" });
    }
    delete() {
      m.deleted();
    }
  },
}));
beforeEach(() => {
  vi.clearAllMocks();
  m.size = 16;
  m.save.mockResolvedValue({ uri: "file://compressed.jpg" });
  m.render.mockResolvedValue({
    width: 4000,
    height: 6000,
    saveAsync: m.save,
    release: m.release,
  });
});
it("maps camera/library and cancellation without adding a package", async () => {
  m.pick
    .mockResolvedValueOnce({ uri: "file://photo.jpg" })
    .mockResolvedValueOnce(null);
  expect(await pickAgentImage("camera")).toBe("file://photo.jpg");
  expect(m.pick).toHaveBeenCalledWith(true);
  expect(await pickAgentImage("library")).toBeNull();
  expect(m.pick).toHaveBeenLastCalledWith(false);
});
it("resizes the longest edge to 1600, saves JPEG q.82, releases refs and deletes only the upload on dispose", async () => {
  const result = await agentImageForm("file://original.jpg");
  expect(m.resize).toHaveBeenCalledWith({ width: 1067, height: 1600 });
  expect(m.save).toHaveBeenCalledWith({ format: "jpeg", compress: 0.82 });
  expect((result.form.get("image") as File).name).toBe("chung-tu.jpg");
  expect(m.deleted).not.toHaveBeenCalled();
  result.dispose();
  result.dispose();
  expect(m.deleted).toHaveBeenCalledOnce();
});
it("rejects oversized files and cleans the output", async () => {
  m.size = 8 * 1024 * 1024 + 1;
  await expect(agentImageForm("file://large.jpg")).rejects.toThrow("8 MB");
  expect(m.deleted).toHaveBeenCalledOnce();
});
