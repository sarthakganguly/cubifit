import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLiveQuery } from "dexie-react-hooks";
import { db, mirrorToSQLite } from "../db";
import { Image as ImageIcon, Video, CheckCircle2 } from "lucide-react";
import { cn } from "../lib/utils";
import { Capacitor } from "@capacitor/core";
import { saveMediaFile } from "../lib/filesystem";
import { Toast, ToastMessage } from "./Toast";

export default function MediaManager() {
  const { t } = useTranslation();
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const handleFileUpload = async (
    exerciseId: number,
    type: "image" | "video",
    file: File,
  ) => {
    if (file.size > 5 * 1024 * 1024) {
      setToast({ id: Date.now(), text: "File size must be less than 5MB.", variant: "error" });
      return;
    }

    setUploadingId(exerciseId);
    try {
      if (Capacitor.isNativePlatform()) {
        const existing = await db.exercises.get(exerciseId);
        const oldUri = existing
          ? type === "image"
            ? existing.image_url
            : existing.video_link
          : undefined;

        const newUri = await saveMediaFile(
          exerciseId,
          type,
          file,
          typeof oldUri === "string" ? oldUri : undefined,
        );

        if (type === "image") {
          await db.exercises.update(exerciseId, { image_url: newUri });
        } else {
          await db.exercises.update(exerciseId, { video_link: newUri });
        }

        const updated = await db.exercises.get(exerciseId);
        if (updated) {
          await mirrorToSQLite("exercises", updated);
        }
      } else {
        if (type === "image") {
          await db.exercises.update(exerciseId, { image_url: file });
        } else {
          await db.exercises.update(exerciseId, { video_link: file });
        }
      }
      setToast({ id: Date.now(), text: `Custom ${type} saved!`, variant: "success" });
    } catch (err) {
      console.error("Failed to upload media", err);
      setToast({ id: Date.now(), text: "Failed to upload media.", variant: "error" });
    } finally {
      setUploadingId(null);
    }
  };

  if (!exercises) return <div className="p-4 text-center text-sm text-text-secondary">Loading exercises...</div>;

  return (
    <div className="mt-2 bg-surface rounded-2xl border border-border overflow-hidden">
      <div className="p-4 border-b border-border bg-primary/10">
        <h3 className="text-xs font-semibold text-primary uppercase tracking-wider">Advanced Media Manager</h3>
        <p className="text-xs text-text-secondary mt-1">
          Upload custom images or videos (Max 5MB). Stored locally on your device.
        </p>
      </div>
      <div className="max-h-[400px] overflow-y-auto p-4 space-y-3">
        {exercises.map((ex) => {
          const hasCustomImage =
            ex.image_url instanceof Blob ||
            (typeof ex.image_url === "string" &&
              ex.image_url !== "" &&
              !ex.image_url.startsWith("/images/"));
          const hasCustomVideo = Boolean(ex.video_link);
          const label = t(`exercises.${ex.name_key}`);

          return (
            <div
              key={ex.exercise_id}
              className="flex flex-col sm:flex-row gap-3 p-3.5 bg-background rounded-xl border border-border items-start sm:items-center justify-between"
            >
              <div className="flex-1 min-w-0">
                <h4 className="font-bold text-sm text-text-primary truncate">{label}</h4>
              </div>
              <div className="flex gap-2.5 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-none">
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={`Upload custom image for ${label}`}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload(ex.exercise_id, "image", file);
                    }}
                    disabled={uploadingId === ex.exercise_id}
                  />
                  <div
                    className={cn(
                      "flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors",
                      hasCustomImage
                        ? "bg-success/15 border-success/30 text-success"
                        : "bg-surface border-border text-text-secondary",
                    )}
                  >
                    {hasCustomImage ? <CheckCircle2 size={15} /> : <ImageIcon size={15} />}
                    <span>Image</span>
                  </div>
                </div>
                <div className="relative flex-1 sm:flex-none">
                  <input
                    type="file"
                    accept="video/*"
                    aria-label={`Upload custom video for ${label}`}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload(ex.exercise_id, "video", file);
                    }}
                    disabled={uploadingId === ex.exercise_id}
                  />
                  <div
                    className={cn(
                      "flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors",
                      hasCustomVideo
                        ? "bg-success/15 border-success/30 text-success"
                        : "bg-surface border-border text-text-secondary",
                    )}
                  >
                    {hasCustomVideo ? <CheckCircle2 size={15} /> : <Video size={15} />}
                    <span>Video</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
