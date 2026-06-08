import { Filesystem, Directory } from "@capacitor/filesystem";
import { Capacitor } from "@capacitor/core";

/**
 * Converts a Blob or File object to a base64 string.
 */
export function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1];
      resolve(base64);
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

/**
 * Saves a custom media file (image or video) to the native device storage.
 * Deletes the old file if an old URI is provided.
 * 
 * @returns The native file URI string (file:///...)
 */
export async function saveMediaFile(
  exerciseId: number,
  type: "image" | "video",
  file: File,
  oldUri?: string
): Promise<string> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Filesystem API is only supported on native platforms.");
  }

  // 1. Delete the old file if it exists to avoid orphaned files
  if (oldUri) {
    await deleteMediaFile(oldUri).catch((err) => {
      console.warn("Failed to delete old media file during overwrite:", err);
    });
  }

  // 2. Generate a unique filename
  const extension = file.name.split(".").pop() || (type === "image" ? "jpg" : "mp4");
  const filename = `exercise_${exerciseId}_${type}_${Date.now()}.${extension}`;

  // 3. Convert file to base64
  const base64Data = await fileToBase64(file);

  // 4. Write the file to the native Data directory
  const writeResult = await Filesystem.writeFile({
    path: filename,
    data: base64Data,
    directory: Directory.Data,
  });

  return writeResult.uri;
}

/**
 * Deletes a file from native storage given its URI or path.
 */
export async function deleteMediaFile(uri: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (!uri || !uri.startsWith("file://")) return;

  try {
    // Extract the filename/path relative to the Directory.Data
    // Capacitor URIs typically end with the filename
    const filename = uri.split("/").pop();
    if (!filename) return;

    await Filesystem.deleteFile({
      path: filename,
      directory: Directory.Data,
    });
  } catch (err) {
    console.error("Failed to delete native file:", uri, err);
  }
}
