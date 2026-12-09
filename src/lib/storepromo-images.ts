import { storeAvatarBucket, storepromoClient } from "./storepromo";

export const maxStoreImageBytes = 5 * 1024 * 1024;
const imageExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function storeImageExtension(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size || file.size > maxStoreImageBytes || !Object.hasOwn(imageExtensions, file.type)) {
    return undefined;
  }
  return imageExtensions[file.type];
}

export async function saveStoreAvatar(storeId: string, previousPath: string | null, file: File) {
  const extension = storeImageExtension(file);
  if (!extension) return { status: "invalid" } as const;

  const db = storepromoClient();
  const storage = db.storage.from(storeAvatarBucket);
  const removeUnused = (path: string) => storage.remove([path]).catch(() => undefined);
  const path = storeId + "/" + crypto.randomUUID() + "." + extension;
  const { error: uploadError } = await storage.upload(path, file, { contentType: file.type });
  if (uploadError) throw uploadError;

  const update = db.from("storepromo_stores").update({ avatar_path: path }).eq("id", storeId);
  const unchanged = previousPath ? update.eq("avatar_path", previousPath) : update.is("avatar_path", null);
  const { data, error } = await unchanged.select("avatar_path").maybeSingle();
  if (error) {
    // Only remove the new file when the database confirmed the write failed.
    if (/^[0-9A-Z]{5}$/.test(error.code ?? "")) void removeUnused(path);
    throw error;
  }
  if (!data) {
    void removeUnused(path);
    return { status: "changed" } as const;
  }

  if (previousPath) void removeUnused(previousPath);
  return { status: "saved", path, url: storage.getPublicUrl(path).data.publicUrl } as const;
}
