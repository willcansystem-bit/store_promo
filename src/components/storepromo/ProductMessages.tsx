import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { demo, storepromoClient } from "@/lib/storepromo";
import { useMarketViewer } from "@/lib/storepromo-cart";
import type { Product, Store } from "@/lib/storepromo";
import { MarketToolPage } from "./MarketTools";
import { useCatalog } from "./useCatalog";

export function MessageProductLink({
  product,
  showLabel = false,
}: {
  product: Product;
  showLabel?: boolean;
}) {
  return (
    <Link
      to="/mensagens"
      search={{ produto: product.id }}
      className={showLabel ? "sp-product-message-link" : "sp-outline sp-card-tool"}
      data-storepromo-auth=""
      aria-label={"Conversar com a loja sobre " + product.name}
    >
      <MessageCircle size={17} aria-hidden="true" />
      {showLabel && "Conversar com a loja"}
    </Link>
  );
}

export function ProductMessagePage({
  productId,
  threadId,
}: {
  productId: string;
  threadId: string;
}) {
  const viewer = useMarketViewer();
  return (
    <MarketToolPage title="Mensagens">
      {demo ? (
        <p>As conversas com as lojas ficam disponíveis no ambiente conectado.</p>
      ) : (
        viewer && <Inbox viewer={viewer} productId={productId} threadId={threadId} />
      )}
    </MarketToolPage>
  );
}

function Inbox({
  viewer,
  productId,
  threadId,
}: {
  viewer: string;
  productId: string;
  threadId: string;
}) {
  const cache = useQueryClient();
  const catalog = useCatalog();
  const inboxKey = ["storepromo", "product-inbox", viewer];
  const inbox = useQuery({
    queryKey: inboxKey,
    retry: false,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await storepromoClient()
        .from("storepromo_product_threads")
        .select("id,buyer_id,store_id,product_id,store_name,product_name,updated_at")
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    const db = storepromoClient();
    const refresh = () =>
      void cache.invalidateQueries({ queryKey: ["storepromo", "product-inbox", viewer] });
    const channel = db
      .channel("storepromo:inbox:" + viewer)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "storepromo_product_threads" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "storepromo_product_threads" },
        refresh,
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [cache, viewer]);
  const selected = inbox.data?.find((thread) =>
    threadId
      ? thread.id === threadId
      : thread.product_id === productId && thread.buyer_id === viewer,
  );
  const product = catalog.data?.products.find((item) => item.id === productId);
  const store = product && catalog.data?.stores.find((item) => item.id === product.store_id);

  return (
    <>
      {inbox.isPending ? (
        <p role="status">Carregando conversas…</p>
      ) : inbox.isError ? (
        <p role="alert">Não foi possível carregar as conversas.</p>
      ) : inbox.data.length > 0 ? (
        <ul className="sp-cart-list" aria-label="Conversas sobre produtos">
          {inbox.data.map((thread) => (
            <li key={thread.id}>
              <Link
                to="/mensagens"
                search={{ conversa: thread.id }}
                className="sp-conversation-link"
                aria-current={selected?.id === thread.id ? "true" : undefined}
              >
                <strong>{thread.product_name}</strong>
                <span>
                  {thread.buyer_id === viewer ? thread.store_name : "Conversa com comprador"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        !productId && <p>Você ainda não tem conversas.</p>
      )}
      {selected ? (
        <Conversation
          key={selected.id}
          viewer={viewer}
          threadId={selected.id}
          title={selected.product_name}
          storeName={selected.store_name}
          buyer={selected.buyer_id === viewer}
        />
      ) : !threadId && product && store && !inbox.isError ? (
        <NewConversation key={product.id} viewer={viewer} product={product} store={store} />
      ) : (
        (productId || threadId) &&
        !inbox.isPending &&
        !inbox.isError &&
        !catalog.isPending && <p role="status">Esta conversa não está disponível.</p>
      )}
    </>
  );
}

function NewConversation({
  viewer,
  product,
  store,
}: {
  viewer: string;
  product: Product;
  store: Store;
}) {
  return (
    <Conversation
      viewer={viewer}
      productId={product.id}
      title={product.name}
      storeName={store.name}
      buyer
    />
  );
}

function Conversation({
  viewer,
  productId,
  threadId,
  title,
  storeName,
  buyer,
}: {
  viewer: string;
  productId?: string;
  threadId?: string;
  title: string;
  storeName: string;
  buyer: boolean;
}) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const key = ["storepromo", "product-messages", viewer, threadId];
  const messages = useQuery({
    queryKey: key,
    enabled: Boolean(threadId),
    retry: false,
    refetchInterval: 15_000,
    queryFn: async () => {
      if (!threadId) return [];
      const { data, error } = await storepromoClient()
        .from("storepromo_product_messages")
        .select("id,thread_id,sender_id,body,created_at")
        .eq("thread_id", threadId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data.reverse();
    },
  });
  useEffect(() => {
    if (!threadId) return;
    const db = storepromoClient();
    const channel = db
      .channel("storepromo:messages:" + threadId)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "storepromo_product_messages",
          filter: "thread_id=eq." + threadId,
        },
        () =>
          void cache.invalidateQueries({
            queryKey: ["storepromo", "product-messages", viewer, threadId],
          }),
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [cache, threadId, viewer]);
  const send = useMutation({
    mutationFn: async (message: string) => {
      const { data, error } = await storepromoClient().rpc("storepromo_send_product_message", {
        p_thread: threadId ?? null,
        p_product: productId ?? null,
        p_body: message,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => {
      setDraft("");
      void cache.invalidateQueries({ queryKey: ["storepromo", "product-inbox", viewer] });
      void cache.invalidateQueries({ queryKey: key });
      if (!threadId) void navigate({ to: "/mensagens", search: { conversa: id }, replace: true });
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() && !send.isPending) send.mutate(draft.trim());
  }

  return (
    <section className="sp-chat" aria-label={"Conversa sobre " + title}>
      <h2>{title}</h2>
      {buyer && <p>{storeName}</p>}
      {threadId && messages.isPending && <p role="status">Carregando mensagens…</p>}
      {messages.isError && <p role="alert">Não foi possível carregar as mensagens.</p>}
      {messages.data && messages.data.length > 0 && (
        <ol className="sp-chat-messages" aria-label="Mensagens da conversa" aria-live="polite">
          {messages.data.map((message) => (
            <li key={message.id} data-own={message.sender_id === viewer}>
              <small>{message.sender_id === viewer ? "Você" : buyer ? "Loja" : "Comprador"}</small>
              <p>{message.body}</p>
            </li>
          ))}
        </ol>
      )}
      <form className="sp-form" onSubmit={submit}>
        <label>
          Sua mensagem
          <textarea
            rows={2}
            value={draft}
            maxLength={2000}
            onChange={(event) => setDraft(event.currentTarget.value)}
            disabled={send.isPending}
            required
          />
        </label>
        <button type="submit" className="sp-button" disabled={!draft.trim() || send.isPending}>
          Enviar mensagem
        </button>
        {send.isError && <p role="alert">Não foi possível enviar. Tente novamente.</p>}
      </form>
    </section>
  );
}
