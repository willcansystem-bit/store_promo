import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { community } from "@/lib/community";
import { supabase } from "@/lib/supabase";

export const OCCURRENCE_MEDIA_BUCKET = "giro-occurrences";
export const OCCURRENCE_MEDIA_LIMIT = 20 * 1024 * 1024;
export const OCCURRENCE_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
];

export const occurrenceStatus = {
  pending: "Em avaliação",
  published: "Publicada",
  rejected: "Recusada",
} as const;
export type OccurrenceStatus = keyof typeof occurrenceStatus;

export type Occurrence = {
  id: string;
  channel_id: string;
  channel_name: string;
  title: string;
  body: string;
  media_path: string;
  submitted_at: string;
  unread?: boolean;
  status?: OccurrenceStatus;
  sender_name?: string | null;
  sender_username?: string | null;
  has_sender?: boolean;
  note?: string | null;
};

export function useOccurrenceSummary() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["occurrence-summary", user?.id],
    enabled: !!user,
    queryFn: () =>
      community<{
        admin: boolean;
        can_review: boolean;
        pending: number;
        unread?: number;
        feedback?: boolean;
      }>("giro_occurrence_summary"),
    refetchInterval: 30_000,
    retry: false,
  });
}

export async function submitOccurrence(
  id: string,
  channel: string,
  title: string,
  body: string,
  file: File,
) {
  const path = await community<string>("giro_start_occurrence", {
    p_id: id,
    p_channel: channel,
    p_title: title,
    p_body: body,
    p_media_type: file.type,
  });
  const { error } = await supabase.storage
    .from(OCCURRENCE_MEDIA_BUCKET)
    .upload(path, file, { contentType: file.type });

  try {
    await community("giro_finish_occurrence", { p_id: id });
  } catch (finishError) {
    throw error ?? finishError;
  }
}

export function occurrenceMediaPath(key: string | null) {
  return key?.startsWith("ocorrencia:") ? key.slice("ocorrencia:".length) : null;
}
