import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Access } from "@/components/giro/Access";
import { PageHeader } from "@/components/giro/AppShell";
import { Button } from "@/components/ui/button";
import { community } from "@/lib/community";
import { supabase } from "@/lib/supabase";
import {
  AD_BUCKET,
  AD_DURATIONS,
  formatAdSchedule,
  maskAdSchedule,
  parseAdSchedule,
  validateAdVideo,
  type AdCampaign,
  type AdDuration,
} from "@/lib/ads";

const PAGE_SIZE = 20;

export const Route = createFileRoute("/anuncios")({
  head: () => ({ meta: [{ title: "Anúncios — Giro+" }] }),
  component: () => (
    <>
      <PageHeader title="Anúncios" />
      <Access role="admin">
        <ManageAds />
      </Access>
    </>
  ),
});

function campaignState(ad: AdCampaign) {
  if (ad.state === "draft") return "Rascunho";
  if (ad.state === "paused") return "Pausado";
  const now = Date.now();
  if (now < Date.parse(ad.starts_at)) return "Agendado";
  return now < Date.parse(ad.ends_at) ? "Em exibição" : "Encerrado";
}

function ManageAds() {
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<AdCampaign | null>(null);
  const cache = useQueryClient();
  const ads = useQuery({
    queryKey: ["admin-ads", offset],
    queryFn: () => community<AdCampaign[]>("giro_admin_ads", { p_offset: offset }),
    retry: false,
  });
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      community("giro_ad_enable", { p_id: id, p_enabled: enabled }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["admin-ads"] }),
  });
  const missing = (ads.error as { code?: string } | null)?.code === "PGRST202";

  return (
    <div className="space-y-5 p-4">
      <Link
        to="/funcoes"
        className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Voltar para Funções
      </Link>
      {ads.isPending && <p>Carregando anúncios…</p>}
      {ads.isError && (
        <div className="space-y-2 rounded-xl border p-3" role="alert">
          <p>
            {missing
              ? "Os anúncios serão liberados após aplicar a migração no Supabase."
              : "Não foi possível carregar os anúncios."}
          </p>
          <Button variant="outline" onClick={() => ads.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {ads.data && (
        <>
          <CampaignForm
            key={editing?.id ?? "new"}
            ad={editing}
            onSaved={() => {
              setEditing(null);
              setOffset(0);
            }}
            onCancel={() => setEditing(null)}
          />
          <section className="space-y-3" aria-label="Campanhas cadastradas">
            <h2 className="font-bold">Campanhas cadastradas</h2>
            {!ads.data.length && (
              <p className="text-sm text-muted-foreground">Nenhum anúncio nesta página.</p>
            )}
            {toggle.isError && (
              <p role="alert" className="text-sm text-destructive">
                {(toggle.error as { message?: string } | null)?.message ??
                  "Não foi possível alterar a campanha."}
              </p>
            )}
            {ads.data.slice(0, PAGE_SIZE).map((ad) => (
              <article key={ad.id} className="space-y-2 rounded-2xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="break-words font-semibold">{ad.sponsor}</h3>
                  <span className="rounded-full bg-secondary px-2 py-1 text-xs">
                    {campaignState(ad)}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {ad.duration_seconds} s · até {ad.daily_limit} por dia por navegador
                </p>
                <p className="text-sm text-muted-foreground">
                  {new Date(ad.starts_at).toLocaleString("pt-BR")} até{" "}
                  {new Date(ad.ends_at).toLocaleString("pt-BR")}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setEditing(ad)}>
                    {ad.state === "draft" ? "Concluir envio" : "Editar agendamento"}
                  </Button>
                  {ad.state !== "draft" && (
                    <Button
                      variant="ghost"
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ id: ad.id, enabled: ad.state !== "enabled" })}
                    >
                      {ad.state === "enabled" ? "Pausar" : "Retomar"}
                    </Button>
                  )}
                </div>
              </article>
            ))}
            {(offset > 0 || ads.data.length > PAGE_SIZE) && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={!offset}
                  onClick={() => setOffset(offset - PAGE_SIZE)}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  disabled={ads.data.length <= PAGE_SIZE}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Próxima
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function CampaignForm({
  ad,
  onSaved,
  onCancel,
}: {
  ad: AdCampaign | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const request = useRef<{ id: string; signature: string; file: File | null } | null>(null);
  const [notice, setNotice] = useState("");
  const cache = useQueryClient();
  const requiresVideo = !ad || ad.state === "draft";
  const save = useMutation({
    mutationFn: async ({
      id,
      sponsor,
      duration,
      limit,
      starts,
      ends,
      file,
    }: {
      id: string;
      sponsor: string;
      duration: AdDuration;
      limit: number;
      starts: string;
      ends: string;
      file: File | null;
    }) => {
      if (file) await validateAdVideo(file);
      const result = await community<{ path: string; state: AdCampaign["state"] }>("giro_ad_save", {
        p_id: id,
        p_sponsor: sponsor,
        p_duration: duration,
        p_limit: limit,
        p_starts: starts,
        p_ends: ends,
        p_media_type: file?.type ?? null,
      });
      if (file && result.state === "draft") {
        const { error } = await supabase.storage.from(AD_BUCKET).upload(result.path, file, {
          contentType: file.type,
          upsert: true,
        });
        if (error) throw error;
        await community("giro_ad_enable", { p_id: id, p_enabled: true });
      }
    },
    onSuccess: () => {
      form.current?.reset();
      request.current = null;
      setNotice(
        requiresVideo
          ? "Anúncio cadastrado para o período selecionado."
          : "Agendamento atualizado.",
      );
      void cache.invalidateQueries({ queryKey: ["admin-ads"] });
      onSaved();
    },
    onError: () => {
      void cache.invalidateQueries({ queryKey: ["admin-ads"] });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    save.reset();
    setNotice("");
    const fields = new FormData(event.currentTarget);
    const sponsor = String(fields.get("sponsor") ?? "").trim();
    const duration = ad?.duration_seconds ?? (Number(fields.get("duration")) as AdDuration);
    const limit = Number(fields.get("limit"));
    const start = parseAdSchedule(String(fields.get("start")));
    const end = parseAdSchedule(String(fields.get("end")));
    if (!start || !end || start >= end) {
      setNotice("Use dd/mm/aaaa hh:mm e escolha um fim posterior ao início.");
      return;
    }
    const fileField = event.currentTarget.elements.namedItem("video") as HTMLInputElement | null;
    const file = fileField?.files?.[0] ?? null;
    if (
      !sponsor ||
      !AD_DURATIONS.includes(duration) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      (requiresVideo && !file)
    ) {
      setNotice("Confira os dados, o vídeo e o período de exibição.");
      return;
    }
    const values = {
      sponsor,
      duration,
      limit,
      starts: start.toISOString(),
      ends: end.toISOString(),
    };
    const signature = JSON.stringify(values);
    if (request.current?.signature !== signature || request.current.file !== file) {
      request.current = { id: ad?.id ?? crypto.randomUUID(), signature, file };
    }
    save.mutate({ ...values, id: request.current.id, file });
  }

  const input = "mt-1 block w-full min-w-0 rounded-xl border bg-background p-2";
  return (
    <form ref={form} onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-4">
      <h2 className="font-bold">{ad ? "Configurar campanha" : "Nova campanha"}</h2>
      <fieldset disabled={save.isPending} className="space-y-3">
        <label className="block">
          Patrocinador
          <input
            name="sponsor"
            required
            maxLength={100}
            defaultValue={ad?.sponsor}
            className={input}
          />
        </label>
        {requiresVideo && (
          <label className="block">
            Vídeo vertical 9:16
            <input
              type="file"
              name="video"
              required
              accept={
                ad
                  ? ad.media_path.endsWith(".mp4")
                    ? "video/mp4"
                    : "video/webm"
                  : "video/mp4,video/webm"
              }
              className={input}
            />
            <span className="text-xs text-muted-foreground">
              MP4 ou WebM, até 50 MB e no máximo 90 segundos.
            </span>
          </label>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Tempo máximo na tela
            <select
              name="duration"
              defaultValue={ad?.duration_seconds ?? 30}
              disabled={Boolean(ad)}
              className={input}
            >
              {AD_DURATIONS.map((duration) => (
                <option key={duration} value={duration}>
                  {duration} segundos
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">
              Se o vídeo acabar antes, o anúncio fecha.
            </span>
          </label>
          <label>
            Exibições por dia por navegador
            <input
              name="limit"
              type="number"
              min={1}
              max={2147483647}
              step={1}
              required
              defaultValue={ad?.daily_limit ?? 1}
              className={input}
            />
          </label>
          <label>
            Início da exibição
            <input
              name="start"
              type="text"
              inputMode="numeric"
              placeholder="dd/mm/aaaa hh:mm"
              maxLength={16}
              onChange={(event) => {
                event.currentTarget.value = maskAdSchedule(event.currentTarget.value);
              }}
              required
              defaultValue={formatAdSchedule(ad ? new Date(ad.starts_at) : new Date())}
              className={input}
            />
          </label>
          <label>
            Fim da exibição
            <input
              name="end"
              type="text"
              inputMode="numeric"
              placeholder="dd/mm/aaaa hh:mm"
              maxLength={16}
              onChange={(event) => {
                event.currentTarget.value = maskAdSchedule(event.currentTarget.value);
              }}
              required
              defaultValue={formatAdSchedule(
                ad ? new Date(ad.ends_at) : new Date(Date.now() + 86400000),
              )}
              className={input}
            />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Use dia/mês/ano e horário de 24 horas. O agendamento usa o horário do dispositivo.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">
            {save.isPending
              ? "Salvando…"
              : requiresVideo
                ? "Agendar anúncio"
                : "Salvar agendamento"}
          </Button>
          {ad && (
            <Button variant="ghost" type="button" onClick={onCancel}>
              Cancelar
            </Button>
          )}
        </div>
      </fieldset>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {(save.error as { message?: string } | null)?.message ??
            "Não foi possível salvar o anúncio."}
        </p>
      )}
    </form>
  );
}
