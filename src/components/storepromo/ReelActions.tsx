import { useEffect, useState, type FormEvent } from "react";
import { Heart, MessageCircle, Share2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type Interactions = { liked: boolean; comments: string[] };
const emptyInteractions: Interactions = { liked: false, comments: [] };

export function ReelActions({ productId, title, productPath }: {
  productId: string;
  title: string;
  productPath: string;
}) {
  const key = `storepromo:reel:${productId}`;
  const [interactions, setInteractions] = useState(emptyInteractions);
  const [draft, setDraft] = useState("");
  const [shareLink, setShareLink] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (typeof saved?.liked === "boolean" && Array.isArray(saved.comments)) {
        setInteractions({ liked: saved.liked, comments: saved.comments.filter((item: unknown) => typeof item === "string") });
      }
    } catch {
      // Interactions still work while the page is open.
    }
  }, [key]);

  function save(next: Interactions) {
    setInteractions(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Retain the current interaction in memory when storage is unavailable.
    }
  }

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const comment = draft.trim();
    if (!comment) return;
    save({ ...interactions, comments: [...interactions.comments, comment] });
    setDraft("");
  }

  async function share() {
    const url = new URL(productPath, window.location.origin).href;
    setFeedback("");
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Link copiado");
    } catch {
      setShareLink(url);
    }
  }

  return (
    <div className="sp-reel-actions" role="group" aria-label="Interações do produto">
      <button type="button" aria-label="Curtir" aria-pressed={interactions.liked}
        onClick={() => save({ ...interactions, liked: !interactions.liked })}>
        <Heart size={18} strokeWidth={1.65} aria-hidden />
      </button>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" aria-label="Comentários">
            <MessageCircle size={18} strokeWidth={1.65} aria-hidden />
            {interactions.comments.length > 0 && <span>{interactions.comments.length}</span>}
          </button>
        </DialogTrigger>
        <DialogContent className="sp-reel-dialog">
          <DialogTitle>Comentários</DialogTitle>
          <DialogDescription>{title}. Os comentários ficam salvos neste navegador.</DialogDescription>
          {interactions.comments.length > 0 && (
            <ul className="sp-reel-comments">
              {interactions.comments.map((comment, index) => <li key={index}>{comment}</li>)}
            </ul>
          )}
          <form className="sp-reel-comment-form" onSubmit={addComment}>
            <label>
              Seu comentário
              <textarea value={draft} maxLength={500} rows={3} onChange={(event) => setDraft(event.target.value)} />
            </label>
            <button type="submit" disabled={!draft.trim()}>Enviar comentário</button>
          </form>
        </DialogContent>
      </Dialog>
      <button type="button" aria-label="Compartilhar" onClick={() => void share()}>
        <Share2 size={18} strokeWidth={1.65} aria-hidden />
      </button>
      <span className="sp-reel-feedback" role="status">{feedback}</span>
      <Dialog open={Boolean(shareLink)} onOpenChange={(open) => { if (!open) setShareLink(""); }}>
        <DialogContent className="sp-reel-dialog">
          <DialogTitle>Compartilhar produto</DialogTitle>
          <DialogDescription>Copie o link do produto para enviar.</DialogDescription>
          <input aria-label="Link do produto" value={shareLink} readOnly onFocus={(event) => event.target.select()} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
