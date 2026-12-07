'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  Bell,
  Heart,
  MessageSquare,
  UserPlus,
  CheckCheck,
  CornerDownRight,
  AtSign,
  Repeat2
} from 'lucide-react';

interface NotificationItem {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'comment_like' | 'comment_reply' | 'mention' | 'repost';
  post_id: string | null;
  reaction?: string | null;
  is_read: boolean;
  created_at: string;
  actor: {
    full_name: string | null;
    username: string;
    avatar_url: string | null;
  };
}

function formatRelativeTime(dateString: string) {
  const now = new Date();
  const past = new Date(dateString);
  const diffInSeconds = Math.floor((past.getTime() - now.getTime()) / 1000);
  const absSeconds = Math.abs(diffInSeconds);

  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

  if (absSeconds < 60) return 'agora';
  if (absSeconds < 3600) return rtf.format(Math.trunc(diffInSeconds / 60), 'minute');
  if (absSeconds < 86400) return rtf.format(Math.trunc(diffInSeconds / 3600), 'hour');
  return rtf.format(Math.trunc(diffInSeconds / 86400), 'day');
}

export default function NotificationsDropdown({ currentUserId }: { currentUserId: string }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const supabase = createClient();

  const fetchNotifications = useCallback(async () => {
    if (!currentUserId) return;

    const { data: notifRows, error } = await supabase
      .from('notifications')
      .select('id, type, post_id, reaction, is_read, created_at, actor_id')
      .eq('recipient_id', currentUserId)
      .in('type', ['like', 'comment', 'follow', 'comment_like', 'comment_reply', 'mention', 'repost'])
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      console.error('Erro ao buscar notificações:', error);
      return;
    }

    if (!notifRows || notifRows.length === 0) {
      setNotifications([]);
      return;
    }

    const actorIds = Array.from(new Set(notifRows.map((n) => n.actor_id)));
    const { data: actorsData, error: actorsError } = await supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url')
      .in('id', actorIds);

    if (actorsError) {
      console.error('Erro ao buscar perfis das notificações:', actorsError);
    }

    const actorsMap = new Map((actorsData || []).map((a) => [a.id, a]));

    const formatted: NotificationItem[] = notifRows.map((item) => ({
      id: item.id,
      type: item.type,
      post_id: item.post_id,
      is_read: item.is_read,
      created_at: item.created_at,
      reaction: item.reaction,
      actor: actorsMap.get(item.actor_id) || {
        full_name: null,
        username: 'usuario',
        avatar_url: null,
      },
    }));

    setNotifications(formatted);
  }, [currentUserId, supabase]);

  useEffect(() => {
    if (!currentUserId) return;
    fetchNotifications();

    const channelName = `notifications:${currentUserId}:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const channel = supabase
  .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${currentUserId}`,
        },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    // Atualiza também quando o usuário volta para a aba do navegador
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      supabase.removeChannel(channel);
    };
  }, [currentUserId, fetchNotifications, supabase]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAllAsRead = async () => {
    if (unreadCount === 0) return;

    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', currentUserId)
      .eq('is_read', false);
  };

  const handleToggleOpen = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState && unreadCount > 0) {
      markAllAsRead();
    }
  };

  const getNotificationDetails = (item: NotificationItem) => {
    switch (item.type) {
case 'like':
     if (item.reaction && item.reaction !== '❤️') {
       return {
         text: `reagiu com ${item.reaction} à sua publicação.`,
         icon: <span className="text-xs leading-none">{item.reaction}</span>,
       };
     }
     return {
       text: 'curtiu sua publicação.',
       icon: <Heart className="h-3.5 w-3.5 fill-red-500 text-red-500" />,
     };
      case 'comment':
        return {
          text: 'comentou na sua publicação.',
          icon: <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />,
        };
      case 'follow':
        return {
          text: 'começou a seguir você.',
          icon: <UserPlus className="h-3.5 w-3.5 text-emerald-500" />,
        };
      case 'comment_like':
        return {
          text: 'curtiu seu comentário.',
          icon: <Heart className="h-3.5 w-3.5 fill-pink-500 text-pink-500" />,
        };
      case 'comment_reply':
        return {
          text: 'respondeu ao seu comentário.',
          icon: <CornerDownRight className="h-3.5 w-3.5 text-indigo-500" />,
        };
        case 'mention':
     return {
       text: 'mencionou você em uma publicação.',
       icon: <AtSign className="h-3.5 w-3.5 text-indigo-500" />,
     };
        case 'repost':
     return {
       text: 'repostou sua publicação.',
       icon: <Repeat2 className="h-3.5 w-3.5 text-emerald-500" />,
     };
    }
  };

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        title="Notificações"
        className="relative rounded-full p-1.5 text-gray-600 transition hover:bg-gray-100 hover:text-indigo-600 dark:text-gray-300 dark:hover:bg-gray-700"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-800 sm:w-96">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-700">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Notificações</h3>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="flex items-center gap-1 text-xs text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar como lidas
              </button>
            )}
          </div>

          <div className="max-h-96 divide-y divide-gray-100 overflow-y-auto dark:divide-gray-700/60">
            {notifications.length === 0 ? (
              <p className="py-8 text-center text-xs text-gray-500">
                Nenhuma notificação por enquanto.
              </p>
            ) : (
              notifications.map((item) => {
                const details = getNotificationDetails(item);
                const actorUsername = item.actor?.username || 'usuario';
                const targetHref = item.post_id ? `/post/${item.post_id}` : `/u/${actorUsername}`;

                return (
                  <Link
                    key={item.id}
                    href={targetHref}
                    onClick={() => setIsOpen(false)}
                    className={`flex items-start gap-3 p-3 transition hover:bg-gray-50 dark:hover:bg-gray-700/50 ${
                      !item.is_read ? 'bg-indigo-50/50 dark:bg-indigo-950/20' : ''
                    }`}
                  >
                    <div className="relative shrink-0">
                      {item.actor?.avatar_url ? (
                        <img
                          src={item.actor.avatar_url}
                          alt={actorUsername}
                          className="h-9 w-9 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500 text-xs font-bold text-white">
                          {actorUsername[0]?.toUpperCase()}
                        </div>
                      )}
                      <span className="absolute -bottom-1 -right-1 rounded-full bg-white p-0.5 shadow dark:bg-gray-800">
                        {details.icon}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 text-xs">
                      <p className="text-gray-800 dark:text-gray-200">
                        <span className="font-semibold">
                          {item.actor?.full_name || `@${actorUsername}`}
                        </span>{' '}
                        {details.text}
                      </p>
                      <span className="mt-0.5 block text-[11px] text-gray-400">
                        {formatRelativeTime(item.created_at)}
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}