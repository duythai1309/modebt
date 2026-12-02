import { expect, it } from "vitest";
import { uploadDimensions } from "./image-resize";
it("limits the long edge without upscaling, preserving orientation and aspect ratios", () => {
  expect(uploadDimensions(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  expect(uploadDimensions(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  expect(uploadDimensions(800, 600)).toEqual({ width: 800, height: 600 });
  expect(() => uploadDimensions(0, 4000)).toThrow();
  expect(() => uploadDimensions(NaN, 1)).toThrow();
});
