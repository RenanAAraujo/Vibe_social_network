'use client';

import { useEffect, useState, useMemo, useRef, Suspense } from 'react';
import { createClient } from '@/lib/supabase/client';
import CreatePostForm from '@/components/CreatePostForm';
import PostCard from '@/components/PostCard';
import {
  LogOut,
  User,
  Search,
  X,
  TrendingUp,
  ArrowUp,
  Loader2,
  ChevronDown,
  Compass,
  Home,
  Sparkles,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import NotificationsDropdown from '@/components/NotificationsDropdown';
import SuggestedUsers from '@/components/SuggestedUsers';
import ChatBadgeLink from '@/components/ChatBadgeLink';
import PostSkeleton from '@/components/PostSkeleton';
import ThemeToggle from '@/components/ThemeToggle';
import StoriesBar from '@/components/StoriesBar';
import ErrorRetryCard from '@/components/ErrorRetryCard';

type FilterType = 'all' | 'following' | 'mine' | 'media' | 'saved';

const PAGE_SIZE = 10;

const POST_SELECT_QUERY = `
  id,
  author_id,
  content_text,
  image_url,
  created_at,
  profiles!posts_author_id_fkey (full_name, username, avatar_url),
  post_likes (user_id, reaction),
  post_reposts (user_id, created_at, profiles (full_name, username)),
  comments (id, body, author_id, parent_id, profiles (username), comment_likes (user_id)),
  saved_posts (user_id),
  poll_options (id, option_text, position),
  poll_votes (option_id, user_id)
`;

function FeedContent() {
  const [posts, setPosts] = useState<any[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [newPostsCount, setNewPostsCount] = useState(0);
  const loadedIdsRef = useRef<Set<string>>(new Set());

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');

  const [supabase] = useState(() => createClient());
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const tagParam = searchParams.get('tag');
    if (tagParam) {
      setSearchQuery(`#${tagParam.replace(/^#/, '')}`);
    }
  }, [searchParams]);

const loadFeed = async () => {
  setLoading(true);
  setFeedError(null);

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;

    if (!user) {
      setLoading(false);
      return;
    }

    setCurrentUserId(user.id);

    const [postsRes, followsRes] = await Promise.all([
      supabase
        .from('posts')
        .select(POST_SELECT_QUERY)
        .order('created_at', { ascending: false })
        .range(0, PAGE_SIZE - 1),
      supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id),
    ]);

    if (postsRes.error) throw postsRes.error;
    if (followsRes.error) throw followsRes.error;

    const initialPosts = postsRes.data || [];
    loadedIdsRef.current = new Set(initialPosts.map((p) => p.id));

    setPosts(initialPosts);
    setHasMore(initialPosts.length === PAGE_SIZE);
    setNewPostsCount(0);
    setFollowingIds((followsRes.data || []).map((f) => f.following_id));
  } catch (err) {
    console.error('Erro ao carregar o feed:', err);
    setFeedError('Falha na conexão ao carregar as publicações do feed.');
  } finally {
    setLoading(false);
  }
};

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;

    setLoadingMore(true);
    try {
      const from = posts.length;
      const to = from + PAGE_SIZE - 1;

      const { data, error } = await supabase
        .from('posts')
        .select(POST_SELECT_QUERY)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;

      const batch = data || [];
      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const uniqueNew = batch.filter((p) => !existingIds.has(p.id));
        uniqueNew.forEach((p) => loadedIdsRef.current.add(p.id));
        return [...prev, ...uniqueNew];
      });

      setHasMore(batch.length === PAGE_SIZE);
    } catch (err) {
      console.error('Erro ao carregar mais publicações:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, []);

  useEffect(() => {
    if (!currentUserId) return;

    let isMounted = true;
    const channelName = `feed-new-posts-${currentUserId}-${Date.now()}`;

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          if (!isMounted) return;
          const inserted = payload.new as { id?: string; author_id?: string };
          if (
            inserted?.id &&
            inserted.author_id !== currentUserId &&
            !loadedIdsRef.current.has(inserted.id)
          ) {
            setNewPostsCount((prev) => prev + 1);
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [currentUserId, supabase]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const compose = params.get('compose');
    const focus = params.get('focus');

    if (compose === '1') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        const textarea = document.querySelector('textarea');
        if (textarea) textarea.focus();
      }, 300);
      window.history.replaceState({}, '', '/');
    } else if (focus === 'search') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        const searchInput = document.querySelector<HTMLInputElement>(
          'input[placeholder*="Buscar"]'
        );
        if (searchInput) searchInput.focus();
      }, 300);
      window.history.replaceState({}, '', '/');
    }
  }, []);

  const handleShowNewPosts = async () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setNewPostsCount(0);
    await loadFeed();
  };

  const trendingHashtags = useMemo(() => {
    const counts = new Map<string, { display: string; count: number }>();

    for (const post of posts) {
      if (!post.content_text) continue;
      const matches: string[] | null = String(post.content_text).match(/#[a-zA-Z0-9_À-ÿ]+/g);
      if (!matches) continue;

      const uniqueInPost = Array.from(new Set(matches.map((t) => t.toLowerCase())));
      for (const lowerTag of uniqueInPost) {
        const original = matches.find((m) => m.toLowerCase() === lowerTag) || lowerTag;
        const current = counts.get(lowerTag);
        if (current) {
          current.count += 1;
        } else {
          counts.set(lowerTag, { display: original, count: 1 });
        }
      }
    }

    return Array.from(counts.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (activeFilter === 'following') {
        const isAuthorFollowed = followingIds.includes(post.author_id);
        const isRepostedByFollowed = (post.post_reposts || []).some((r: { user_id: string }) =>
          followingIds.includes(r.user_id)
        );
        if (!isAuthorFollowed && !isRepostedByFollowed) return false;
      }
      if (activeFilter === 'mine' && post.author_id !== currentUserId) return false;
      if (activeFilter === 'media' && !post.image_url) return false;
      if (activeFilter === 'saved') {
        return (post.saved_posts || []).some((s: { user_id: string }) => s.user_id === currentUserId);
      }

      const query = searchQuery.trim().toLowerCase();
      if (!query) return true;

      if (query.startsWith('#')) {
        const postTags = (post.content_text?.match(/#[a-zA-Z0-9_À-ÿ]+/g) || []).map((t: string) =>
          t.toLowerCase()
        );
        return postTags.includes(query);
      }

      const contentMatch = post.content_text?.toLowerCase().includes(query);
      const nameMatch = post.profiles?.full_name?.toLowerCase().includes(query);
      const usernameMatch = post.profiles?.username?.toLowerCase().includes(query.replace(/^@/, ''));

      return Boolean(contentMatch || nameMatch || usernameMatch);
    });
  }, [posts, searchQuery, activeFilter, currentUserId, followingIds]);

  const sortedFilteredPosts = useMemo(() => {
    return [...filteredPosts].sort((a, b) => {
      const getLatestActivity = (post: any) => {
        let latest = new Date(post.created_at).getTime();
        for (const r of post.post_reposts || []) {
          if (r.user_id === currentUserId || followingIds.includes(r.user_id)) {
            const repostTime = new Date(r.created_at || post.created_at).getTime();
            if (repostTime > latest) latest = repostTime;
          }
        }
        return latest;
      };
      return getLatestActivity(b) - getLatestActivity(a);
    });
  }, [filteredPosts, currentUserId, followingIds]);

  const handlePostDeleted = (deletedPostId: string) => {
    loadedIdsRef.current.delete(deletedPostId);
    setPosts((prev) => prev.filter((post) => post.id !== deletedPostId));
  };

  const handleFollowChange = (targetUserId: string, isNowFollowing: boolean) => {
    setFollowingIds((prev) =>
      isNowFollowing ? [...prev, targetUserId] : prev.filter((id) => id !== targetUserId)
    );
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const hasActiveSearch = searchQuery.trim() !== '' || activeFilter !== 'all';

  const filterTabs: { id: FilterType; label: string }[] = [
    { id: 'all', label: 'Para você' },
    { id: 'following', label: 'Seguindo' },
    { id: 'media', label: 'Fotos' },
    { id: 'mine', label: 'Meus' },
    { id: 'saved', label: 'Salvos' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Cabeçalho Mobile / Tablet (oculto no Desktop grande onde há sidebar) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 px-4 py-3 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#090d16]/80 lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-violet-600 to-fuchsia-500 text-white shadow-md shadow-indigo-500/20">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="bg-gradient-to-r from-indigo-600 via-violet-500 to-fuchsia-500 bg-clip-text text-xl font-extrabold tracking-tight text-transparent dark:from-indigo-400 dark:via-violet-400 dark:to-fuchsia-400">
              Vibe
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            {currentUserId && (
              <>
                <ChatBadgeLink currentUserId={currentUserId} />
                <NotificationsDropdown currentUserId={currentUserId} />
              </>
            )}
            <button
              onClick={handleLogout}
              title="Sair"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Container Principal em 3 Colunas no Desktop */}
      <div className="mx-auto flex max-w-6xl justify-center gap-6 px-4 pt-4 lg:pt-6">
        {/* COLUNA 1: Sidebar Esquerda (Desktop) */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-6 flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60">
            <div>
              {/* Marca Vibe */}
              <Link href="/" className="mb-6 flex items-center gap-2.5 px-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-violet-600 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/25">
                  <Sparkles className="h-5 w-5" />
                </span>
                <span className="bg-gradient-to-r from-indigo-600 via-violet-500 to-fuchsia-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent dark:from-indigo-400 dark:via-violet-400 dark:to-fuchsia-400">
                  Vibe
                </span>
              </Link>

              {/* Links de Navegação */}
              <nav className="space-y-1.5">
                <Link
                  href="/"
                  className="flex items-center gap-3 rounded-xl bg-indigo-50/90 px-3.5 py-2.5 text-sm font-semibold text-indigo-600 transition dark:bg-indigo-500/15 dark:text-indigo-400"
                >
                  <Home className="h-5 w-5" />
                  <span>Página Inicial</span>
                </Link>

                <Link
                  href="/explore"
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                >
                  <Compass className="h-5 w-5" />
                  <span>Explorar</span>
                </Link>

                <Link
                  href="/profile"
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                >
                  <User className="h-5 w-5" />
                  <span>Meu Perfil</span>
                </Link>
              </nav>

              {/* Ações Rápidas (Chat, Notificações, Tema) */}
              {currentUserId && (
                <div className="mt-5 flex items-center justify-around rounded-xl border border-slate-200/70 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/50">
                  <ChatBadgeLink currentUserId={currentUserId} />
                  <NotificationsDropdown currentUserId={currentUserId} />
                  <ThemeToggle />
                </div>
              )}
            </div>

            <button
              onClick={handleLogout}
              className="mt-6 flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/30 dark:hover:text-red-400"
            >
              <LogOut className="h-5 w-5" />
              <span>Sair da conta</span>
            </button>
          </div>
        </aside>

        {/* COLUNA 2: Feed Central Limpo */}
        <main className="w-full max-w-xl flex-1 pb-10">
          {/* Pílula flutuante de Novas Publicações em Tempo Real */}
          {newPostsCount > 0 && (
            <div className="sticky top-16 z-20 mb-3 flex justify-center lg:top-4">
              <button
                type="button"
                onClick={handleShowNewPosts}
                className="flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:scale-105"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span>
                  {newPostsCount === 1
                    ? 'Ver 1 nova publicação'
                    : `Ver ${newPostsCount} novas publicações`}
                </span>
              </button>
            </div>
          )}

          {/* Stories */}
          {currentUserId && <StoriesBar currentUserId={currentUserId} />}

          {/* Criador de Post */}
          {currentUserId && <CreatePostForm onPostCreated={loadFeed} />}

          {/* Barra de Abas Segmentadas (Estilo Threads/X) */}
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
            {filterTabs.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Busca Mobile/Tablet (no desktop ela fica na coluna direita) */}
          <div className="mb-4 xl:hidden">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar posts, #hashtags ou @pessoas..."
                className="w-full rounded-2xl border border-slate-200/80 bg-white py-2.5 pl-10 pr-9 text-sm shadow-sm focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900/70 dark:text-white"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Lista de Publicações */}
          {loading ? (
            <div className="space-y-4">
              <PostSkeleton />
              <PostSkeleton />
              <PostSkeleton />
            </div>
            ) : feedError ? (
            <ErrorRetryCard
              title="Erro ao carregar o feed"
              message={feedError}
              onRetry={loadFeed}
              retrying={loading}
            />
            ) : posts.length === 0 ? (

            <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-sm text-slate-500">
                Nenhuma publicação ainda. Seja o primeiro a compartilhar algo!
              </p>
            </div>
          ) : sortedFilteredPosts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {activeFilter === 'saved'
                  ? 'Você ainda não salvou nenhuma publicação.'
                  : activeFilter === 'following' && followingIds.length === 0
                  ? 'Você ainda não segue ninguém.'
                  : 'Nenhuma publicação encontrada para esse filtro.'}
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('all');
                }}
                className="mt-3 rounded-full bg-indigo-50 px-4 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-400"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <>
              {sortedFilteredPosts.map((post) => {
                const repostsList = post.post_reposts || [];
                const myRepost = repostsList.find((r: any) => r.user_id === currentUserId);
                const followingRepost = repostsList.find((r: any) =>
                  followingIds.includes(r.user_id)
                );

                let repostedByLabel: string | null = null;
                if (myRepost) {
                  repostedByLabel = 'Você repostou';
                } else if (followingRepost?.profiles) {
                  repostedByLabel = `Repostado por ${
                    followingRepost.profiles.full_name || `@${followingRepost.profiles.username}`
                  }`;
                }

                return (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUserId={currentUserId!}
                    repostedByLabel={repostedByLabel}
                    onPostDeleted={handlePostDeleted}
                    onHashtagClick={(tag) => {
                      setActiveFilter('all');
                      setSearchQuery(tag);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                );
              })}

              {hasMore ? (
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-indigo-500"
                  >
                    {loadingMore ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                        <span>Carregando...</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-4 w-4" />
                        <span>Carregar mais publicações</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                posts.length > PAGE_SIZE && (
                  <p className="py-4 text-center text-xs text-slate-400">
                    Você chegou ao fim do feed.
                  </p>
                )
              )}
            </>
          )}
        </main>

        {/* COLUNA 3: Sidebar Direita (Busca, Assuntos em Alta e Sugestões) */}
        <aside className="hidden w-80 shrink-0 xl:block">
          <div className="sticky top-6 space-y-4">
            {/* Caixa de Busca */}
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar no Vibe..."
                  className="w-full rounded-xl border border-slate-200/80 bg-slate-50/80 py-2 pl-10 pr-9 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/70 dark:text-white dark:focus:bg-slate-950"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    title="Limpar busca"
                    className="absolute right-3 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {hasActiveSearch && !loading && (
                <p className="mt-2 px-1 text-[11px] text-slate-500">
                  Exibindo {sortedFilteredPosts.length}{' '}
                  {sortedFilteredPosts.length === 1 ? 'resultado' : 'resultados'}
                </p>
              )}
            </div>

            {/* Assuntos em Alta */}
            {!loading && trendingHashtags.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-indigo-500" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Assuntos em alta
                    </h2>
                  </div>
                  <Link
                    href="/explore"
                    className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Ver tudo
                  </Link>
                </div>

                <div className="flex flex-wrap gap-2">
                  {trendingHashtags.map((item) => {
                    const isSelected = searchQuery.trim().toLowerCase() === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setSearchQuery(isSelected ? '' : item.display)}
                        className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                          isSelected
                            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                            : 'bg-slate-100/90 text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300'
                        }`}
                      >
                        <span>{item.display}</span>
                        <span className="text-[10px] opacity-70">{item.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sugestões para Seguir */}
            {!loading && currentUserId && (
              <SuggestedUsers
                currentUserId={currentUserId}
                followingIds={followingIds}
                onFollowChange={handleFollowChange}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-xl p-4">
          <PostSkeleton />
          <PostSkeleton />
        </div>
      }
    >
      <FeedContent />
    </Suspense>
  );
}