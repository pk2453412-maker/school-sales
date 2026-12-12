"use client";

import Link from "next/link";
import { Bell, CheckCheck, ExternalLink, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NotificationItem = {
  id: string;
  notificationType: string;
  title: string;
  message: string;
  actionUrl: string | null;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  readAt: string | null;
  createdAt: string;
};

function formatRelative(iso: string) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

function NotificationContent({
  items,
  unreadCount,
  loading,
  onMarkRead,
  onMarkAllRead,
  onClose,
}: {
  items: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClose?: () => void;
}) {
  return (
    <div className="flex h-full max-h-[75dvh] flex-col">
      <div className="border-border flex items-center justify-between gap-2 border-b pb-3">
        <div>
          <h2 className="text-base font-semibold">Notifications</h2>
          <p className="text-secondary mt-0.5 text-xs">
            {unreadCount > 0
              ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}`
              : "All caught up"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onMarkAllRead}
              className="text-xs"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Mark all read
            </Button>
          )}
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="size-10 min-h-10 px-0"
              onClick={onClose}
              aria-label="Close notifications"
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        {loading && !items.length ? (
          <p className="text-secondary py-8 text-center text-sm">
            Loading notifications...
          </p>
        ) : !items.length ? (
          <div className="py-6">
            <EmptyState
              title="You're all caught up"
              description="New account updates, reminders, and approvals will appear here."
            />
          </div>
        ) : (
          <ul className="divide-border divide-y">
            {items.map((item) => {
              const unread = !item.readAt;
              return (
                <li
                  key={item.id}
                  className={cn(
                    "space-y-1.5 rounded-lg p-3 transition-colors",
                    unread ? "bg-primary/5" : "hover:bg-muted/50",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm leading-5 font-medium">
                      {unread && (
                        <span
                          aria-label="Unread"
                          className="bg-primary mr-1.5 inline-block size-2 rounded-full align-middle"
                        />
                      )}
                      {item.title}
                    </p>
                    {unread && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="text-primary shrink-0 text-xs font-medium hover:underline"
                      >
                        Read
                      </button>
                    )}
                  </div>
                  <p className="text-secondary text-xs leading-5">
                    {item.message}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <time
                      dateTime={item.createdAt}
                      className="text-secondary text-[11px]"
                    >
                      {formatRelative(item.createdAt)}
                    </time>
                    {item.actionUrl && (
                      <Link
                        href={item.actionUrl}
                        onClick={() => {
                          if (unread) onMarkRead(item.id);
                          onClose?.();
                        }}
                        className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                      >
                        Open
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function NotificationCenter() {
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data.items) ? data.items : []);
      setUnreadCount(
        typeof data.unreadCount === "number" ? data.unreadCount : 0,
      );
    } catch {
      // Ignore transient offline errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function markRead(id: string) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
      ),
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    }).catch(() => undefined);
  }

  async function markAllRead() {
    const nowIso = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) => ({ ...item, readAt: item.readAt ?? nowIso })),
    );
    setUnreadCount(0);
    await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => undefined);
  }

  const bellBadge = unreadCount > 0 && (
    <span className="bg-danger absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-semibold text-white">
      {unreadCount > 99 ? "99+" : unreadCount}
    </span>
  );

  return (
    <>
      <div className="relative hidden sm:block">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
          title="Notifications"
          aria-expanded={desktopOpen}
          className="text-secondary hover:bg-muted hover:text-foreground relative size-10 min-h-10 px-0"
          onClick={() => {
            const next = !desktopOpen;
            setDesktopOpen(next);
            if (next) loadNotifications();
          }}
        >
          <Bell aria-hidden="true" className="size-[18px]" />
          {bellBadge}
        </Button>
        {desktopOpen && (
          <div className="border-border bg-card absolute top-12 right-0 z-50 w-[min(380px,calc(100vw-2rem))] rounded-xl border p-4 shadow-lg">
            <NotificationContent
              items={items}
              unreadCount={unreadCount}
              loading={loading}
              onMarkRead={markRead}
              onMarkAllRead={markAllRead}
              onClose={() => setDesktopOpen(false)}
            />
          </div>
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        className="relative size-11 min-h-11 px-0 sm:hidden"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        onClick={() => {
          setMobileOpen(true);
          loadNotifications();
        }}
      >
        <Bell aria-hidden="true" className="size-[18px]" />
        {bellBadge}
      </Button>
      <Sheet
        open={mobileOpen}
        title="Notifications"
        onClose={() => setMobileOpen(false)}
      >
        <NotificationContent
          items={items}
          unreadCount={unreadCount}
          loading={loading}
          onMarkRead={markRead}
          onMarkAllRead={markAllRead}
          onClose={() => setMobileOpen(false)}
        />
      </Sheet>
    </>
  );
}
