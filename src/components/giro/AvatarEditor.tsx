import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

function validateAvatar(file: Pick<File, "type" | "size">) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Escolha uma imagem JPEG, PNG ou WebP.");
  if (file.size > 5 * 1024 * 1024) throw new Error("A imagem deve ter no máximo 5 MB.");
}

export function AvatarEditor({
  onSave,
  busy,
  hasPhoto,
}: {
  onSave: (blob: Blob) => Promise<void>;
  busy: boolean;
  hasPhoto: boolean;
}) {
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const request = useRef(0);
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    return () => {
      request.current += 1;
    };
  }, []);
  useEffect(() => {
    if (!image || !canvas.current) return;
    const context = canvas.current.getContext("2d");
    const side = Math.min(image.width, image.height) / zoom;
    context?.clearRect(0, 0, 512, 512);
    context?.drawImage(
      image,
      ((image.width - side) * horizontal) / 100,
      ((image.height - side) * vertical) / 100,
      side,
      side,
      0,
      0,
      512,
      512,
    );
  }, [image, zoom, horizontal, vertical]);
  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        disabled={busy || saving}
        onClick={() => fileInput.current?.click()}
      >
        {hasPhoto ? "Trocar foto" : "Adicionar foto"}
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={busy || saving}
        hidden
        aria-label="Escolher arquivo da foto de perfil"
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          const version = ++request.current;
          setError("");
          try {
            validateAvatar(file);
            const bitmap = await createImageBitmap(file);
            if (
              bitmap.width * bitmap.height > 40000000 ||
              Math.min(bitmap.width, bitmap.height) < 64
            ) {
              bitmap.close();
              throw new Error("Use uma imagem entre 64 pixels e 40 megapixels.");
            }
            if (version !== request.current) {
              bitmap.close();
              return;
            }
            setImage(bitmap);
            setZoom(1);
            setHorizontal(50);
            setVertical(50);
          } catch (error) {
            if (version === request.current)
              setError(error instanceof Error ? error.message : "Imagem inválida.");
          }
        }}
      />
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        JPEG, PNG ou WebP até 5 MB. A foto será recortada e otimizada para 512 × 512 pixels.
      </p>
      {image && (
        <>
          <canvas
            ref={canvas}
            width={512}
            height={512}
            aria-label="Prévia do recorte da foto"
            className="h-48 w-48 rounded-full border"
          />
          <label className="block">
            Zoom
            <input
              aria-label="Zoom da foto"
              type="range"
              min="1"
              max="4"
              step="0.05"
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
              className="block w-full"
            />
          </label>
          <label className="block">
            Enquadramento horizontal
            <input
              aria-label="Enquadramento horizontal"
              type="range"
              min="0"
              max="100"
              value={horizontal}
              onChange={(event) => setHorizontal(Number(event.target.value))}
              className="block w-full"
            />
          </label>
          <label className="block">
            Enquadramento vertical
            <input
              aria-label="Enquadramento vertical"
              type="range"
              min="0"
              max="100"
              value={vertical}
              onChange={(event) => setVertical(Number(event.target.value))}
              className="block w-full"
            />
          </label>
          <Button
            type="button"
            disabled={busy || saving}
            onClick={() => {
              if (!canvas.current || busy || saving) return;
              setSaving(true);
              setError("");
              canvas.current.toBlob(
                async (blob) => {
                  try {
                    if (!blob) throw new Error("Não foi possível preparar a foto.");
                    await onSave(blob);
                    setImage(null);
                  } catch {
                    setError("Não foi possível salvar a foto. Tente novamente.");
                  } finally {
                    setSaving(false);
                  }
                },
                "image/webp",
                0.85,
              );
            }}
          >
            {busy || saving ? "Salvando foto…" : "Salvar foto"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy || saving}
            onClick={() => {
              request.current += 1;
              setImage(null);
              setError("");
            }}
          >
            Cancelar recorte
          </Button>
        </>
      )}
    </div>
  );
}
