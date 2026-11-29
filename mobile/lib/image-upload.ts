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
  let uri = "";
  try {
    for (const width of [2000, 1400, 1000, 700]) {
      const ctx = ImageManipulator.manipulate(asset.uri);
      if (asset.width > width) ctx.resize({ width });
      const rendered = await ctx.renderAsync();
      const output = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.75,
      });
      rendered.release();
      ctx.release();
      if (uri && Platform.OS !== "web") {
        const old = new File(uri);
        if (old.exists) old.delete();
      }
      uri = output.uri;
      const size =
        Platform.OS === "web"
          ? (await (await fetch(uri)).blob()).size
          : new File(uri).size;
      if (size > 0 && size <= LIMIT) {
        const form = new FormData();
        if (Platform.OS === "web")
          form.append("image", await (await fetch(uri)).blob(), "trang-so.jpg");
        else
          form.append("image", {
            uri,
            type: "image/jpeg",
            name: "trang-so.jpg",
          } as unknown as Blob);
        return {
          form,
          dispose: () => {
            try {
              if (Platform.OS === "web") URL.revokeObjectURL(uri);
              else {
                const f = new File(uri);
                if (f.exists) f.delete();
              }
            } catch {}
          },
        };
      }
    }
    throw new Error(
      "Ảnh vẫn vượt quá 4 MB. Bạn chụp gần từng phần trang sổ nhé.",
    );
  } catch (e) {
    if (uri && Platform.OS !== "web") {
      try {
        new File(uri).delete();
      } catch {}
    }
    throw e;
  }
}
