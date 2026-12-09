import { useState } from "react";
import { ChannelAvatar } from "@/components/giro/Brand";
import type { Store } from "@/lib/storepromo";

export function StoreAvatar({ store, size = 40 }: { store: Pick<Store, "name" | "avatar_url">; size?: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = store.avatar_url;
  if (!url || failedUrl === url) {
    return <ChannelAvatar channel={{ name: store.name, color: "#FF6A00" }} size={size} />;
  }
  return (
    <img
      src={url}
      alt=""
      className="sp-store-avatar"
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailedUrl(url)}
    />
  );
}
