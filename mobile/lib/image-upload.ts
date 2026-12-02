import {
  IMAGE_JPEG_QUALITY,
  uploadDimensions,
  resizeWebImage,
} from "./image-resize";
import * as Picker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { Platform } from "react-native";
const LIMIT = 4 * 1024 * 1024;
export async function pickImage(camera: boolean) {
  if (camera) {
    const permission = await Picker.requestCameraPermissionsAsync();
    if (!permission.granted)
      throw new Error(
        "Cần quyền máy ảnh để chụp trang sổ. Bạn có thể chọn ảnh có sẵn.",
      );
  }
  const result = await (camera
    ? Picker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 })
    : Picker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 }));
  if (result.canceled) return null;
  return result.assets[0];
}
export async function imageForm(asset: Picker.ImagePickerAsset) {
  if (Platform.OS === "web") {
    const response = await fetch(asset.uri);
    if (!response.ok) throw new Error("Chưa đọc được ảnh.");
    const resized = await resizeWebImage(await response.blob());
    if (resized.bytes > LIMIT)
      throw new Error("Ảnh vượt quá 4 MB. Bạn chụp gần từng phần nhé.");
    const form = new FormData();
    form.append("image", resized.blob, "trang-so.jpg");
    return {
      form,
      dispose: () => {},
      metrics: { originalBytes: resized.originalBytes, bytes: resized.bytes },
    };
  }
  const ctx = ImageManipulator.manipulate(asset.uri);
  let original: Awaited<ReturnType<typeof ctx.renderAsync>> | undefined,
    rendered: typeof original;
  let uri = "";
  try {
    original = await ctx.renderAsync();
    rendered = original;
    const size = uploadDimensions(original.width, original.height);
    if (size.width !== original.width || size.height !== original.height) {
      ctx.resize(size);
      rendered = await ctx.renderAsync();
    }
    uri = (
      await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: IMAGE_JPEG_QUALITY,
      })
    ).uri;
    const file = new File(uri);
    if (!file.size || file.size > LIMIT)
      throw new Error("Ảnh vượt quá 4 MB. Bạn chụp gần từng phần nhé.");
    const form = new FormData();
    form.append("image", file, "trang-so.jpg");
    let disposed = false;
    return {
      form,
      dispose: () => {
        if (!disposed) {
          disposed = true;
          try {
            new File(uri).delete();
          } catch {}
        }
      },
    };
  } catch (e) {
    if (uri)
      try {
        new File(uri).delete();
      } catch {}
    throw e;
  } finally {
    if (rendered !== original) rendered?.release();
    original?.release();
    ctx.release();
  }
}
