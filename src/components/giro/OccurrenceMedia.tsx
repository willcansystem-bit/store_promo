import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { OCCURRENCE_MEDIA_BUCKET } from "@/lib/occurrences";
import { supabase } from "@/lib/supabase";

export function OccurrenceMedia({ path, alt }: { path: string; alt: string }) {
  const { user } = useAuth();
  const media = useQuery({
    queryKey: ["occurrence-media", user?.id, path],
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(OCCURRENCE_MEDIA_BUCKET)
        .createSignedUrl(path, 300);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 4 * 60_000,
    refetchInterval: 4 * 60_000,
    retry: false,
  });

  if (media.isError) {
    return (
      <button type="button" className="rounded-xl border px-3 py-2" onClick={() => media.refetch()}>
        Tentar carregar a mídia
      </button>
    );
  }
  if (!media.data) return <p className="text-sm text-muted-foreground">Carregando mídia…</p>;

  const className = "max-h-[34rem] w-full rounded-2xl border bg-black/5 object-contain";
  return /\.(mp4|webm)$/i.test(path) ? (
    <video
      src={media.data}
      controls
      playsInline
      preload="metadata"
      className={className}
      aria-label={alt}
    />
  ) : (
    <img src={media.data} alt={alt} loading="lazy" className={className} />
  );
}
