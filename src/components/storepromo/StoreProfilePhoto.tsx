import { useState, type FormEvent } from "react";
import type { Registration } from "@/lib/storepromo";
import { saveStoreAvatar } from "@/lib/storepromo-images";
import { StoreAvatar } from "./StoreAvatar";

export function StoreProfilePhoto({
  store, onSaved, onStale,
}: {
  store: Registration;
  onSaved: (path: string, url: string) => void;
  onStale: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function savePhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const file = form.querySelector<HTMLInputElement>("input[type=file]")?.files?.[0];
    if (!(file instanceof File)) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await saveStoreAvatar(store.id, store.avatar_path ?? null, file);
      if (result.status === "invalid") {
        setMessage("Selecione uma foto JPG, PNG ou WebP de até 5 MB.");
      } else if (result.status === "changed") {
        onStale();
        setMessage("A foto mudou em outra sessão. Confira a foto atual e tente novamente.");
      } else {
        onSaved(result.path, result.url);
        form.reset();
        setMessage("Foto do perfil atualizada.");
      }
    } catch {
      onStale();
      setMessage("Não foi possível confirmar a troca da foto. Confira a foto atual antes de tentar novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sp-form sp-store-photo-form" onSubmit={savePhoto}>
      <div className="sp-store-photo">
        <StoreAvatar store={store} size={64} />
        <label>
          Foto do perfil da loja
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required />
          <span className="sp-demo">JPG, PNG ou WebP de até 5 MB.</span>
        </label>
      </div>
      <button type="submit" className="sp-outline" disabled={busy}>Salvar foto</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
