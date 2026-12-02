import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  activeAds,
  adVideoUrl,
  AD_IDLE_MS,
  chooseAd,
  readAdPlayback,
  recordAdPlayback,
  type ActiveAd,
} from "@/lib/ads";

type PlayingAd = ActiveAd & { url: string; closeAt: number };

export function SponsoredAds({ enabled }: { enabled: boolean }) {
  const attemptedOpening = useRef(false);
  const [ad, setAd] = useState<PlayingAd | null>(null);

  useEffect(() => {
    if (!enabled || ad) return;
    let disposed = false;
    let running = false;
    let timer: number | undefined;
    let opening = !attemptedOpening.current;
    let wasHidden = document.hidden;
    let revision = 0;
    let next = Date.now() + (opening ? 0 : AD_IDLE_MS);

    function arm() {
      window.clearTimeout(timer);
      if (!disposed && !running && !document.hidden) {
        timer = window.setTimeout(() => void show(), Math.max(0, next - Date.now()));
      }
    }
    function onScroll() {
      if (opening) return;
      revision += 1;
      next = Date.now() + AD_IDLE_MS;
      arm();
    }
    function requestOpening() {
      opening = true;
      revision += 1;
      next = Date.now();
      arm();
    }
    function onVisibilityChange() {
      if (document.hidden) {
        wasHidden = true;
        arm();
      } else if (wasHidden) {
        wasHidden = false;
        requestOpening();
      }
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) requestOpening();
    }
    async function show() {
      if (disposed || running || document.hidden || Date.now() < next) return arm();
      running = true;
      const requestRevision = revision;
      attemptedOpening.current = true;
      const stillEligible = () => !disposed && !document.hidden && requestRevision === revision;
      try {
        const { ads, day } = await activeAds();
        const available = [...ads];
        const receivedAt = Date.now();
        while (stillEligible()) {
          const option = chooseAd(available, readAdPlayback(day));
          if (!option) break;
          available.splice(available.indexOf(option), 1);
          let url: string;
          try {
            url = await adVideoUrl(option.media_path);
          } catch {
            continue;
          }
          if (!stillEligible()) break;
          const remaining = option.remaining_seconds * 1000 - (Date.now() - receivedAt);
          if (remaining <= 0 || !recordAdPlayback(option, day)) continue;
          setAd({
            ...option,
            url,
            closeAt: Date.now() + Math.min(option.duration_seconds * 1000, remaining),
          });
          break;
        }
      } catch {
        // No paid placement should block access to the app if loading fails.
      } finally {
        running = false;
        if (requestRevision === revision) {
          opening = false;
          next = Date.now() + AD_IDLE_MS;
        }
        arm();
      }
    }

    arm();
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [enabled, ad]);

  useEffect(() => {
    if (!ad) return;
    const timer = window.setTimeout(() => setAd(null), Math.max(0, ad.closeAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [ad]);

  if (!enabled || !ad) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) setAd(null);
      }}
    >
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 aspect-[9/16] w-[min(100dvw,56.25dvh)] -translate-x-1/2 -translate-y-1/2 overflow-hidden bg-black">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 bg-linear-to-b from-black/80 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-8 text-white">
            <div className="min-w-0">
              <DialogDescription className="text-xs text-white">
                Publicidade · Patrocinado
              </DialogDescription>
              <DialogTitle className="truncate text-sm">{ad.sponsor}</DialogTitle>
            </div>
            <DialogClose className="pointer-events-auto flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-black/75 px-3 text-xs font-semibold text-white hover:bg-black">
              <X className="size-4" aria-hidden="true" /> Fechar anúncio
            </DialogClose>
          </div>
          <video
            src={ad.url}
            aria-label={`Vídeo patrocinado por ${ad.sponsor}`}
            autoPlay
            muted
            playsInline
            controls
            preload="auto"
            onEnded={() => setAd(null)}
            onError={() => setAd(null)}
            className="block size-full object-cover"
          />
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
