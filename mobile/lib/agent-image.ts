import { IMAGE_JPEG_QUALITY, uploadDimensions, resizeWebImage } from "./image-resize";
import { Platform } from "react-native";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { pickImage } from "./image-upload";
export async function pickAgentImage(
  source: "camera" | "library",
): Promise<string | null> {
  // Expo's web picker uses an input[type=file]; call directly from a user gesture.
  return (await pickImage(source === "camera"))?.uri ?? null;
}
export async function agentImageForm(uri: string) {
  if(Platform.OS==="web"){
    const input=await fetch(uri);if(!input.ok)throw new Error("Chưa đọc được ảnh bạn chọn.");
    const resized=await resizeWebImage(await input.blob());
    if(resized.bytes>8*1024*1024)throw new Error("Ảnh vượt 8 MB. Bạn chụp gần từng phần nhé.");
    const form=new FormData();form.append("image",resized.blob,"chung-tu.jpg");
    return {form,dispose:()=>{},metrics:{originalBytes:resized.originalBytes,bytes:resized.bytes,width:resized.width,height:resized.height}};
  }
  const ctx = ImageManipulator.manipulate(uri);
  let image: Awaited<ReturnType<typeof ctx.renderAsync>> | undefined;
  let original: typeof image;
  let output = "";
  const dispose = () => {
    if (!output) return;
    try {
      if (Platform.OS === "web") URL.revokeObjectURL(output);
      else {
        const file = new File(output);
        if (file.exists) file.delete();
      }
    } catch {}
    output = "";
  };
  try {
    original = await ctx.renderAsync();
    image = original;
    const size=uploadDimensions(original.width,original.height);
    if(size.width!==original.width||size.height!==original.height){
      ctx.resize(size);
      image = await ctx.renderAsync();
    }
    output = (await image.saveAsync({ format: SaveFormat.JPEG, compress: IMAGE_JPEG_QUALITY }))
      .uri;
    const value =
      Platform.OS === "web"
        ? await (await fetch(output)).blob()
        : new File(output);
    if (!value.size || value.size > 8 * 1024 * 1024)
      throw new Error("Ảnh trống hoặc vượt 8 MB. Bạn chụp gần từng phần nhé.");
    const form = new FormData();
    form.append("image", value, "chung-tu.jpg");
    return { form, dispose };
  } catch (error) {
    dispose();
    throw error;
  } finally {
    if (image !== original) image?.release();
    original?.release();
    ctx.release();
  }
}
