import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { community } from "@/lib/community";

export type AppNotification = {
  id: string;
  kind: "urgent" | "post" | "reply" | "decision" | "note";
  title: string;
  detail: string;
  slug: string | null;
  at: string;
  unread: boolean;
};

type NotificationFeed = {
  enabled: boolean | null;
  unread: number;
  latest_at: string | null;
  items: AppNotification[];
};

export function useNotifications() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["notifications", user?.id],
    enabled: Boolean(user),
    queryFn: () => community<NotificationFeed>("giro_notifications"),
    refetchInterval: 25000,
    retry: false,
  });
}

export function useNotificationPreference() {
  const { user } = useAuth();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) =>
      community<boolean>("giro_set_notification_preference", { p_enabled: enabled }),
    onSuccess: (enabled) => {
      cache.setQueryData<NotificationFeed>(["notifications", user?.id], (current) =>
        current?.enabled === enabled ? current : { enabled, unread: 0, latest_at: null, items: [] },
      );
      void cache.invalidateQueries({ queryKey: ["notifications", user?.id] });
    },
  });
}
