'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  isChatSoundEnabled,
  playSubtleMessageSound,
  setChatSoundEnabled,
} from '@/lib/notificationSound';

interface UnreadMessagesContextValue {
  unreadMessagesCount: number;
  soundEnabled: boolean;
  toggleSound: () => void;
  refreshUnreadCount: () => Promise<void>;
}

const UnreadMessagesContext = createContext<UnreadMessagesContextValue>({
  unreadMessagesCount: 0,
  soundEnabled: true,
  toggleSound: () => {},
  refreshUnreadCount: async () => {},
});

export function UnreadMessagesProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [supabase] = useState(() => createClient());
  const [userId, setUserId] = useState<string | null>(null);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    setSoundEnabled(isChatSoundEnabled());
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setUnreadMessagesCount(0);
      return;
    }

    setUserId(user.id);

    const { count } = await supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('recipient_id', user.id)
      .eq('is_read', false);

    setUnreadMessagesCount(count || 0);
  }, [supabase]);

  useEffect(() => {
    refreshUnreadCount();
  }, [refreshUnreadCount, pathname]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`global-unread-messages:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `recipient_id=eq.${userId}`,
        },
        () => {
          setUnreadMessagesCount((prev) => prev + 1);

          const isTabInBackground =
            typeof document !== 'undefined' && document.hidden;
          const isOutsideMessagesPage = pathname !== '/messages';

          if (isTabInBackground || isOutsideMessagesPage) {
            playSubtleMessageSound();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `recipient_id=eq.${userId}`,
        },
        () => {
          refreshUnreadCount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, pathname, supabase, refreshUnreadCount]);

  // Atualiza também o título da aba do navegador quando houver mensagens não lidas
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const baseTitle = document.title.replace(/^\(\d+\)\s*/, '');
    document.title =
      unreadMessagesCount > 0 ? `(${unreadMessagesCount}) ${baseTitle}` : baseTitle;
  }, [unreadMessagesCount]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setChatSoundEnabled(next);
    if (next) {
      playSubtleMessageSound();
    }
  };

  return (
    <UnreadMessagesContext.Provider
      value={{
        unreadMessagesCount,
        soundEnabled,
        toggleSound,
        refreshUnreadCount,
      }}
    >
      {children}
    </UnreadMessagesContext.Provider>
  );
}

export function useUnreadMessages() {
  return useContext(UnreadMessagesContext);
}