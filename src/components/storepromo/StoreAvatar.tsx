import { useState } from "react";
import type { Store } from "@/lib/storepromo";

export function StoreAvatar({ store, size = 40 }: { store: Pick<Store, "name" | "avatar_url">; size?: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = store.avatar_url;
  if (!url || failedUrl === url) {
    return (
      <span
        aria-hidden="true"
        className="sp-store-avatar sp-store-avatar-initials"
        style={{ width: size, height: size, fontSize: size * 0.36 }}
      >
        {Array.from(store.name.trim()).slice(0, 2).join("")}
      </span>
    );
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
