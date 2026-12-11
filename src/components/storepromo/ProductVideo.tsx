import { useState } from "react";
import { Play } from "lucide-react";
import { productVideoBucket, storepromoClient } from "@/lib/storepromo";

export function ProductVideo({ path }: { path: string }) {
  const [player, setPlayer] = useState<{ path: string; url: string }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  async function play() {
    if (loading) return;
    setLoading(true);
    setError(false);
    try {
      const { data, error: failure } = await storepromoClient()
        .storage.from(productVideoBucket)
        .createSignedUrl(path, 300);
      if (failure || !data?.signedUrl) throw failure;
      setPlayer({ path, url: data.signedUrl });
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="sp-product-video">
      {player?.path === path ? (
        <video
          controls
          playsInline
          muted
          autoPlay
          preload="none"
          src={player.url}
          onError={() => {
            setPlayer(undefined);
            setError(true);
          }}
          aria-label="Vídeo do produto"
        />
      ) : (
        <button type="button" className="sp-outline" disabled={loading} onClick={() => void play()}>
          <Play size={16} aria-hidden="true" />
          {loading ? "Carregando vídeo…" : "Assistir vídeo"}
        </button>
      )}
      {error && <p role="alert">Não foi possível abrir o vídeo. Tente de novo.</p>}
    </div>
  );
}
