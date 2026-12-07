'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Home, Search, PlusSquare, MessageSquare, User, Compass } from 'lucide-react';

export default function MobileBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [userId, setUserId] = useState<string | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Não exibe a barra nas páginas de autenticação
  const isAuthPage =
    pathname?.startsWith('/login') ||
    pathname?.startsWith('/register') ||
    pathname?.startsWith('/auth');

  useEffect(() => {
    if (isAuthPage) return;

    let isMounted = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const initNavData = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || !isMounted) return;
      setUserId(user.id);

      const fetchUnreadCount = async () => {
        const { count } = await supabase
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .eq('receiver_id', user.id)
          .eq('is_read', false);

        if (isMounted) {
          setUnreadMessages(count || 0);
        }
      };

      await fetchUnreadCount();

      if (!isMounted) return;

      // Nome único evita colisão de canal durante o ciclo de montagem do React Strict Mode
      const channelName = `mobile-nav-unread-${user.id}-${Date.now()}`;
      channel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'messages',
            filter: `receiver_id=eq.${user.id}`,
          },
          () => {
            fetchUnreadCount();
          }
        )
        .subscribe();
    };

    initNavData();

    return () => {
      isMounted = false;
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [isAuthPage, pathname, supabase]);

  if (isAuthPage || !userId) return null;

  const handleCreatePostClick = () => {
    if (pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        const textarea = document.querySelector('textarea');
        if (textarea) textarea.focus();
      }, 350);
    } else {
      router.push('/?compose=1');
    }
  };

const navItems = [
  {
    label: 'Feed',
    href: '/',
    icon: Home,
    active: pathname === '/',
  },
  {
    label: 'Explorar',
    href: '/explore',
    icon: Compass,
    active: pathname === '/explore',
  },
];
  return (
    <nav
      aria-label="Navegação mobile"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/80 bg-white/90 px-2 py-1.5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#090d16]/90 md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium transition ${
                item.active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {/* Botão Central: Nova Publicação */}
        <button
          type="button"
          onClick={handleCreatePostClick}
          className="flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium text-indigo-600 transition hover:scale-105 dark:text-indigo-400"
        >
          <PlusSquare className="h-6 w-6" />
          <span>Publicar</span>
        </button>

        {/* Mensagens com Badge de Não Lidas */}
        <Link
          href="/messages"
          className={`relative flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium transition ${
            pathname?.startsWith('/messages')
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <div className="relative">
            <MessageSquare className="h-5 w-5" />
            {unreadMessages > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {unreadMessages > 9 ? '9+' : unreadMessages}
              </span>
            )}
          </div>
          <span>Mensagens</span>
        </Link>

        {/* Meu Perfil */}
        <Link
          href="/profile"
          className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium transition ${
            pathname === '/profile'
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <User className="h-5 w-5" />
          <span>Perfil</span>
        </Link>
      </div>
    </nav>
  );
}