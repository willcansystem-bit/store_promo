import { useState, type FormEvent } from "react";
import { ShoppingCart } from "lucide-react";
import { Link } from "@tanstack/react-router";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useMarketViewer, useStoreCart } from "@/lib/storepromo-cart";
import type { Product } from "@/lib/storepromo";

export function CartProductAction({
  product,
  showLabel = false,
}: {
  product: Product;
  showLabel?: boolean;
}) {
  const viewer = useMarketViewer();
  const cart = useStoreCart();
  const [variantId, setVariantId] = useState("");
  const [saved, setSaved] = useState<ReturnType<typeof cart.add>>(false);
  const variants = product.variants ?? [];
  const variant = variants.find((item) => item.id === variantId);
  const stock = variants.length ? (variant?.stock ?? 0) : product.stock;
  const existing = cart.lines.find(
    (line) => line.productId === product.id && line.variantId === (variant?.id ?? null),
  );
  const max = Math.max(0, Math.min(stock, 20) - (existing?.quantity ?? 0));

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = Number(new FormData(event.currentTarget).get("quantity"));
    if (!viewer || !Number.isInteger(quantity) || quantity < 1 || quantity > max) return;
    setSaved(
      cart.add(
        { productId: product.id, variantId: variant?.id ?? null, quantity },
        Math.min(stock, 20),
      ),
    );
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) {
          setSaved(false);
          setVariantId("");
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className={showLabel ? "sp-product-action sp-reel-buy" : "sp-outline sp-card-tool"}
          data-storepromo-auth=""
          aria-label={"Adicionar " + product.name + " ao carrinho"}
          disabled={product.made_to_order || product.stock < 1}
        >
          <ShoppingCart size={17} aria-hidden="true" />
          {showLabel && "Adicionar ao carrinho"}
        </button>
      </DialogTrigger>
      <DialogContent className="sp-login-dialog">
        <DialogTitle>Adicionar ao carrinho</DialogTitle>
        <DialogDescription>{product.name}</DialogDescription>
        {saved ? (
          <>
            <p role="status">
              {saved === "browser" && "Produto adicionado ao carrinho."}
              {saved === "tab" && "Produto adicionado ao carrinho desta aba. Mantenha a aba aberta."}
              {saved === "memory" &&
                "O navegador bloqueou o armazenamento. O produto fica no carrinho até você recarregar ou fechar a página."}
            </p>
            <DialogClose asChild>
              <Link to="/carrinho" className="sp-shop-link">
                Ver carrinho
              </Link>
            </DialogClose>
          </>
        ) : (
          <form className="sp-form" onSubmit={add}>
            {variants.length > 0 && (
              <label>
                Opção
                <select
                  required
                  value={variantId}
                  onChange={(event) => setVariantId(event.currentTarget.value)}
                >
                  <option value="">Selecione uma opção</option>
                  {variants.map((item) => (
                    <option key={item.id} value={item.id} disabled={item.stock < 1}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Quantidade
              <input
                key={variantId}
                name="quantity"
                type="number"
                min={1}
                max={max || undefined}
                defaultValue={1}
                disabled={max < 1}
                required
              />
            </label>
            {stock > 0 && max === 0 && (
              <p>Toda a quantidade disponível para este item já está no carrinho.</p>
            )}
            <button className="sp-button" type="submit" disabled={!viewer || max < 1}>
              Adicionar ao carrinho
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
