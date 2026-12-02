import { community } from "@/lib/community";
import { supabase } from "@/lib/supabase";

export const AD_BUCKET = "giro-ads";
export const AD_MEDIA_LIMIT = 50 * 1024 * 1024;
export const AD_DURATIONS = [30, 60, 90] as const;
export const AD_IDLE_MS = 10 * 60 * 1000;
const PLAYBACK_STATE = "giro:ads";
let fallbackPlayback: AdPlayback = { day: "", last: null, counts: {} };

export type AdDuration = (typeof AD_DURATIONS)[number];

export type SponsoredAd = {
  id: string;
  sponsor: string;
  media_path: string;
  duration_seconds: AdDuration;
  daily_limit: number;
};
export type AdCampaign = SponsoredAd & {
  starts_at: string;
  ends_at: string;
  state: "draft" | "enabled" | "paused";
};
export type ActiveAd = SponsoredAd & { remaining_seconds: number };
export type AdPlayback = { day: string; last: string | null; counts: Record<string, number> };

export function chooseAd<T extends SponsoredAd>(ads: T[], playback: AdPlayback) {
  return ads
    .filter(({ id, daily_limit }) => (playback.counts[id] ?? 0) < daily_limit)
    .sort(
      (a, b) =>
        Number(a.id === playback.last) - Number(b.id === playback.last) ||
        (playback.counts[a.id] ?? 0) - (playback.counts[b.id] ?? 0),
    )[0];
}

export function playbackOnDay(playback: AdPlayback, day: string): AdPlayback {
  return playback.day === day ? playback : { day, last: playback.last, counts: {} };
}

export function readAdPlayback(day: string): AdPlayback {
  let playback = fallbackPlayback;
  try {
    const stored = window.localStorage.getItem(PLAYBACK_STATE);
    if (stored) {
      const candidate = JSON.parse(stored) as Partial<AdPlayback> | null;
      if (
        candidate &&
        typeof candidate.day === "string" &&
        candidate.counts &&
        typeof candidate.counts === "object" &&
        Object.values(candidate.counts).every((value) => Number.isSafeInteger(value) && value >= 0)
      ) {
        playback = {
          day: candidate.day,
          last: typeof candidate.last === "string" ? candidate.last : null,
          counts: candidate.counts,
        };
      }
    }
  } catch {
    // The in-memory count still applies when persistent storage is unavailable.
  }
  return playbackOnDay(playback, day);
}

export function recordAdPlayback(ad: SponsoredAd, day: string) {
  const current = readAdPlayback(day);
  const count = current.counts[ad.id] ?? 0;
  if (count >= ad.daily_limit) return false;
  const playback: AdPlayback = {
    day,
    last: ad.id,
    counts: { ...current.counts, [ad.id]: count + 1 },
  };
  fallbackPlayback = playback;
  try {
    window.localStorage.setItem(PLAYBACK_STATE, JSON.stringify(playback));
  } catch {
    // Fall back to the count for this app session.
  }
  return true;
}

export function activeAds() {
  return community<{ day: string; ads: ActiveAd[] }>("giro_active_ads");
}

export async function adVideoUrl(path: string) {
  const { data, error } = await supabase.storage.from(AD_BUCKET).createSignedUrl(path, 120);
  if (error) throw error;
  return data.signedUrl;
}

export function maskAdSchedule(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 12);
  const date = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)]
    .filter(Boolean)
    .join("/");
  const time = [digits.slice(8, 10), digits.slice(10, 12)].filter(Boolean).join(":");
  return time ? date + " " + time : date;
}

export function formatAdSchedule(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString();
  return (
    local.slice(8, 10) +
    "/" +
    local.slice(5, 7) +
    "/" +
    local.slice(0, 4) +
    " " +
    local.slice(11, 16)
  );
}

export function parseAdSchedule(value: string) {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4}) ([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!parts) return null;
  const [, day, month, year, hour, minute] = parts;
  const date = new Date(year + "-" + month + "-" + day + "T" + hour + ":" + minute);
  return Number.isFinite(date.getTime()) && formatAdSchedule(date) === value.trim() ? date : null;
}

export function adVideoMetadataError(width: number, height: number, duration: number) {
  if (!height || !width || Math.abs(width / height - 9 / 16) > 0.002) {
    return "O vídeo deve ser vertical em 9:16.";
  }
  if (!Number.isFinite(duration) || duration <= 0)
    return "Não foi possível ler a duração do vídeo.";
  if (duration > 90) return "O vídeo deve ter no máximo 90 segundos.";
  return null;
}

export function validateAdVideo(file: File): Promise<void> {
  if (
    !["video/mp4", "video/webm"].includes(file.type) ||
    !file.size ||
    file.size > AD_MEDIA_LIMIT
  ) {
    return Promise.reject(new Error("Escolha um vídeo MP4 ou WebM de até 50 MB."));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const timeout = window.setTimeout(
      () => finish(new Error("O vídeo demorou para carregar. Tente outro arquivo.")),
      10_000,
    );
    function finish(error?: Error) {
      window.clearTimeout(timeout);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      if (error) reject(error);
      else resolve();
    }
    video.preload = "metadata";
    video.onerror = () => finish(new Error("Não foi possível ler o vídeo."));
    video.onloadedmetadata = () => {
      const { videoWidth: width, videoHeight: height, duration } = video;
      const error = adVideoMetadataError(width, height, duration);
      finish(error ? new Error(error) : undefined);
    };
    video.src = url;
  });
}
