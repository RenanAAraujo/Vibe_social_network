'use client';

import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import { useUnreadMessages } from '@/context/UnreadMessagesContext';

export default function ChatBadgeLink({ currentUserId }: { currentUserId: string }) {
  const { unreadMessagesCount } = useUnreadMessages();

  if (!currentUserId) return null;

  return (
    <Link
      href="/messages"
      title="Mensagens"
      aria-label="Mensagens"
      className="relative rounded-full p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-indigo-400"
    >
      <MessageSquare className="h-5 w-5" />
      {unreadMessagesCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-1 text-[10px] font-bold text-white shadow-xs">
          {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
        </span>
      )}
    </Link>
  );
}