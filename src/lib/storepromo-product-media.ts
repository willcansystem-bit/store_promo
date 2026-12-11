import { productPhotoBucket, productVideoBucket, storepromoClient } from "./storepromo";

export const maxProductVideoSeconds = 8;
export const maxProductVideoBytes = 640 * 1024;
export const maxProductPhotoBytes = 220 * 1024;

const photoInput = ["image/jpeg", "image/png", "image/webp"];
const videoInput = ["video/mp4", "video/webm", "video/quicktime"];

export const productPhotoTypes = photoInput.join(",");
export const productMediaTypes = [...photoInput, ...videoInput].join(",");

export class ProductMediaError extends Error {}

type PreparedMedia = { photo: Blob; video?: Blob };
type ProductMediaPaths = { image_path: string | null; video_path?: string | null };

function surface(width: number, height: number, limit: number) {
  if (!width || !height)
    throw new ProductMediaError("Não foi possível ler as dimensões do arquivo.");
  const scale = Math.min(1, limit / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.floor((width * scale) / 2) * 2);
  canvas.height = Math.max(2, Math.floor((height * scale) / 2) * 2);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new ProductMediaError("O aparelho não conseguiu preparar a mídia.");
  return { canvas, context };
}

async function photoFrom(source: CanvasImageSource, width: number, height: number) {
  for (const [limit, quality] of [
    [720, 0.78],
    [640, 0.67],
    [480, 0.58],
  ] as const) {
    const { canvas, context } = surface(width, height, limit);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const result = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (result?.size && result.size <= maxProductPhotoBytes && result.type === "image/jpeg")
      return result;
  }
  throw new ProductMediaError("Não foi possível gerar uma foto leve. Escolha outra imagem.");
}

function loadMedia(
  element: HTMLImageElement | HTMLVideoElement,
  url: string,
  event: "load" | "loadeddata",
) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(fail, 12_000);
    function clean() {
      window.clearTimeout(timer);
      element.removeEventListener(event, ready);
      element.removeEventListener("error", fail);
    }
    function ready() {
      clean();
      resolve();
    }
    function fail() {
      clean();
      reject(
        new ProductMediaError(
          "Não foi possível abrir o arquivo. Tente uma foto JPG ou um vídeo MP4.",
        ),
      );
    }
    element.addEventListener(event, ready);
    element.addEventListener("error", fail);
    element.src = url;
  });
}

async function recordVideo(source: HTMLVideoElement) {
  const mimeType = [
    "video/mp4;codecs=avc1.42001f",
    "video/mp4",
    "video/webm;codecs=vp8",
    "video/webm",
  ].find((type) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type));
  const { canvas, context } = surface(source.videoWidth, source.videoHeight, 480);
  if (!mimeType || typeof canvas.captureStream !== "function") {
    throw new ProductMediaError(
      "Este aparelho não consegue compactar o vídeo. Use outro navegador ou publique uma foto.",
    );
  }
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const stream = canvas.captureStream(20);
  try {
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 400_000 });
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let frame = 0;
      let timer = 0;
      let failure: ProductMediaError | undefined;
      function clean() {
        window.clearTimeout(timer);
        window.cancelAnimationFrame(frame);
        document.removeEventListener("visibilitychange", visibilityChanged);
        source.pause();
      }
      function finish(error?: ProductMediaError) {
        failure ??= error;
        clean();
        if (recorder.state !== "inactive") recorder.stop();
        else if (failure) reject(failure);
      }
      function visibilityChanged() {
        if (document.hidden)
          finish(new ProductMediaError("Mantenha a tela aberta enquanto o vídeo é compactado."));
      }
      function draw() {
        if (source.ended) {
          finish();
          return;
        }
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        frame = window.requestAnimationFrame(draw);
      }
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = () =>
        finish(new ProductMediaError("Não foi possível compactar este vídeo."));
      recorder.onstop = () => {
        clean();
        if (failure) {
          reject(failure);
          return;
        }
        const type = recorder.mimeType.split(";")[0] ?? "";
        const result = new Blob(chunks, { type });
        if (
          !result.size ||
          result.size > maxProductVideoBytes ||
          !["video/mp4", "video/webm"].includes(type)
        ) {
          reject(
            new ProductMediaError("O vídeo não coube no limite de 640 KB. Tente um trecho menor."),
          );
          return;
        }
        resolve(result);
      };
      recorder.start();
      timer = window.setTimeout(
        () => {
          finish(
            source.currentTime + 0.35 < source.duration
              ? new ProductMediaError("Não foi possível reproduzir o vídeo para compactação.")
              : undefined,
          );
        },
        Math.min(maxProductVideoSeconds * 1_000, source.duration * 1_000 + 300),
      );
      document.addEventListener("visibilitychange", visibilityChanged);
      void source
        .play()
        .then(() => {
          if (recorder.state === "recording") draw();
        })
        .catch(() =>
          finish(new ProductMediaError("Não foi possível reproduzir o vídeo para compactação.")),
        );
    });
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

export async function prepareProductMedia(
  file: File,
  videoAvailable: boolean,
): Promise<PreparedMedia> {
  const isVideo = videoInput.includes(file.type);
  if (isVideo && !videoAvailable)
    throw new ProductMediaError("O envio de vídeo ainda está indisponível para esta loja.");
  if (
    !file.size ||
    (!isVideo && !photoInput.includes(file.type)) ||
    file.size > (isVideo ? 40 : 20) * 1024 * 1024
  ) {
    throw new ProductMediaError(
      "Escolha uma foto JPG, PNG ou WebP de até 20 MB, ou um vídeo MP4, MOV ou WebM de até 40 MB.",
    );
  }

  const url = URL.createObjectURL(file);
  try {
    if (!isVideo) {
      const image = new Image();
      await loadMedia(image, url, "load");
      return { photo: await photoFrom(image, image.naturalWidth, image.naturalHeight) };
    }
    const source = document.createElement("video");
    source.muted = true;
    source.playsInline = true;
    source.preload = "auto";
    try {
      await loadMedia(source, url, "loadeddata");
      if (
        !Number.isFinite(source.duration) ||
        source.duration <= 0 ||
        source.duration > maxProductVideoSeconds
      ) {
        throw new ProductMediaError("Escolha um vídeo de até 8 segundos.");
      }
      const photo = await photoFrom(source, source.videoWidth, source.videoHeight);
      return { photo, video: await recordVideo(source) };
    } finally {
      source.pause();
      source.removeAttribute("src");
      source.load();
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function removeUnusedProductMedia(paths: ProductMediaPaths) {
  const db = storepromoClient();
  await Promise.allSettled([
    paths.image_path ? db.storage.from(productPhotoBucket).remove([paths.image_path]) : undefined,
    paths.video_path ? db.storage.from(productVideoBucket).remove([paths.video_path]) : undefined,
  ]);
}

export async function uploadProductMedia(
  storeId: string,
  media: PreparedMedia,
  videoAvailable: boolean,
) {
  const db = storepromoClient();
  const base = storeId + "/" + crypto.randomUUID();
  const image_path = base + ".jpg";
  const photo = await db.storage.from(productPhotoBucket).upload(image_path, media.photo, {
    contentType: media.photo.type,
    cacheControl: "31536000",
  });
  if (photo.error) throw photo.error;
  if (!media.video) return { image_path, ...(videoAvailable ? { video_path: null } : {}) };

  const video_path = base + (media.video.type === "video/mp4" ? ".mp4" : ".webm");
  try {
    const video = await db.storage.from(productVideoBucket).upload(video_path, media.video, {
      contentType: media.video.type,
      cacheControl: "3600",
    });
    if (video.error) throw video.error;
    return { image_path, video_path };
  } catch (error) {
    await removeUnusedProductMedia({ image_path, video_path });
    throw error;
  }
}
