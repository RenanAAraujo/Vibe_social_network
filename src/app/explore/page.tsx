'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import PostCard from '@/components/PostCard';
import PostSkeleton from '@/components/PostSkeleton';
import ThemeToggle from '@/components/ThemeToggle';
import ErrorRetryCard from '@/components/ErrorRetryCard';
import { useToast } from '@/context/ToastContext';
import {
  ArrowLeft,
  Compass,
  TrendingUp,
  Award,
  Flame,
  MessageSquare,
  UserPlus,
  UserCheck,
  Hash,
} from 'lucide-react';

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

interface RankedCreator {
  id: string;
  full_name: string | null;
  username: string;
  avatar_url: string | null;
  score: number;
  postsCount: number;
  interactionsCount: number;
}

export default function ExplorePage() {
  const [supabase] = useState(() => createClient());
  const { showToast } = useToast();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [weeklyPosts, setWeeklyPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSort, setActiveSort] = useState<'trending' | 'discussed'>('trending');

  const loadExploreData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (user) {
        setCurrentUserId(user.id);
        const { data: followsData, error: followsError } = await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', user.id);

        if (followsError) throw followsError;
        setFollowingIds((followsData || []).map((f) => f.following_id));
      }

      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      const { data: recentPosts, error } = await supabase
        .from('posts')
        .select(POST_SELECT_QUERY)
        .gte('created_at', sevenDaysAgo)
        .order('created_at', { ascending: false })
        .limit(60);

      if (error) throw error;

      if (!recentPosts || recentPosts.length < 3) {
        const { data: fallbackPosts, error: fallbackError } = await supabase
          .from('posts')
          .select(POST_SELECT_QUERY)
          .order('created_at', { ascending: false })
          .limit(30);

        if (fallbackError) throw fallbackError;
        setWeeklyPosts(fallbackPosts || []);
      } else {
        setWeeklyPosts(recentPosts);
      }
    } catch (err) {
      console.error('Erro ao carregar página Explorar:', err);
      setLoadError('Não foi possível carregar os destaques e rankings da semana.');
      showToast('Não foi possível carregar os destaques.', 'error');
    } finally {
      setLoading(false);
    }
  }, [supabase, showToast]);

  useEffect(() => {
    loadExploreData();
  }, [loadExploreData]);

  const trendingTopics = useMemo(() => {
    const topicMap = new Map<
      string,
      { display: string; postsCount: number; engagementScore: number }
    >();

    for (const post of weeklyPosts) {
      if (!post.content_text) continue;
      const matches: string[] | null = String(post.content_text).match(/#[a-zA-Z0-9_À-ÿ]+/g);
      if (!matches) continue;

      const postEngagement =
        1 +
        (post.post_likes?.length || 0) * 2 +
        (post.comments?.length || 0) * 3 +
        (post.post_reposts?.length || 0) * 4;

      const uniqueTags = Array.from(new Set(matches.map((t) => t.toLowerCase())));
      for (const lowerTag of uniqueTags) {
        const original = matches.find((m) => m.toLowerCase() === lowerTag) || lowerTag;
        const existing = topicMap.get(lowerTag);
        if (existing) {
          existing.postsCount += 1;
          existing.engagementScore += postEngagement;
        } else {
          topicMap.set(lowerTag, {
            display: original,
            postsCount: 1,
            engagementScore: postEngagement,
          });
        }
      }
    }

    return Array.from(topicMap.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.engagementScore - a.engagementScore)
      .slice(0, 8);
  }, [weeklyPosts]);

  const topCreators = useMemo(() => {
    const creatorMap = new Map<string, RankedCreator>();

    for (const post of weeklyPosts) {
      if (!post.profiles?.username) continue;

      const likesCount = post.post_likes?.length || 0;
      const commentsCount = post.comments?.length || 0;
      const repostsCount = post.post_reposts?.length || 0;
      const interactions = likesCount + commentsCount + repostsCount;
      const score = 5 + likesCount * 2 + commentsCount * 3 + repostsCount * 4;

      const existing = creatorMap.get(post.author_id);
      if (existing) {
        existing.score += score;
        existing.postsCount += 1;
        existing.interactionsCount += interactions;
      } else {
        creatorMap.set(post.author_id, {
          id: post.author_id,
          full_name: post.profiles.full_name,
          username: post.profiles.username,
          avatar_url: post.profiles.avatar_url,
          score,
          postsCount: 1,
          interactionsCount: interactions,
        });
      }
    }

    return Array.from(creatorMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }, [weeklyPosts]);

  const popularPosts = useMemo(() => {
    return [...weeklyPosts].sort((a, b) => {
      if (activeSort === 'discussed') {
        const diffComments = (b.comments?.length || 0) - (a.comments?.length || 0);
        if (diffComments !== 0) return diffComments;
      }

      const getScore = (post: any) =>
        (post.post_likes?.length || 0) * 2 +
        (post.comments?.length || 0) * 3 +
        (post.post_reposts?.length || 0) * 4;

      const diffScore = getScore(b) - getScore(a);
      if (diffScore !== 0) return diffScore;

      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [weeklyPosts, activeSort]);

  const handleToggleFollow = async (targetUserId: string) => {
    if (!currentUserId || togglingUserId) return;

    const alreadyFollowing = followingIds.includes(targetUserId);
    setTogglingUserId(targetUserId);

    try {
      if (alreadyFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId)
          .eq('following_id', targetUserId);

        if (error) throw error;
        setFollowingIds((prev) => prev.filter((id) => id !== targetUserId));
      } else {
        const { error } = await supabase
          .from('follows')
          .insert({ follower_id: currentUserId, following_id: targetUserId });

        if (error) throw error;
        setFollowingIds((prev) => [...prev, targetUserId]);
        showToast('Você começou a seguir este criador!', 'success');
      }
    } catch (err) {
      console.error('Erro ao seguir criador:', err);
      showToast('Não foi possível concluir a ação.', 'error');
    } finally {
      setTogglingUserId(null);
    }
  };

  const handlePostDeleted = (deletedPostId: string) => {
    setWeeklyPosts((prev) => prev.filter((post) => post.id !== deletedPostId));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/80 px-4 py-3.5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#090d16]/80">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar ao Feed
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-sm">
                <Compass className="h-4 w-4" />
              </span>
              <h1 className="text-base font-bold tracking-tight">Explorar</h1>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 p-4 pb-10">
        {loading ? (
          <div className="space-y-4">
            <div className="h-36 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/65" />
            <div className="h-56 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/65" />
            <PostSkeleton />
            <PostSkeleton />
          </div>
        ) : loadError ? (
          <ErrorRetryCard
            title="Erro ao carregar o Explorar"
            message={loadError}
            onRetry={loadExploreData}
            retrying={loading}
          />
        ) : (
          <>
            {/* 1. Tópicos & Hashtags em Alta */}
            <section className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/65">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-indigo-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Tópicos em Alta na Semana
                  </h2>
                </div>
                <span className="text-[11px] text-slate-400">Clique para filtrar</span>
              </div>

              {trendingTopics.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma #hashtag em destaque esta semana. Use #hashtags nas suas publicações para aparecer aqui!
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {trendingTopics.map((topic, idx) => (
                    <Link
                      key={topic.key}
                      href={`/?tag=${encodeURIComponent(topic.display.replace(/^#/, ''))}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 transition hover:border-indigo-400/70 hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-950/30"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600/15 to-violet-600/15 text-xs font-bold text-indigo-600 dark:from-indigo-500/20 dark:to-violet-500/20 dark:text-indigo-300">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {topic.display}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {topic.postsCount}{' '}
                            {topic.postsCount === 1 ? 'publicação' : 'publicações'}
                          </p>
                        </div>
                      </div>
                      <Hash className="h-4 w-4 shrink-0 text-slate-400" />
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* 2. Ranking de Criadores em Alta */}
            {topCreators.length > 0 && (
              <section className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/65">
                <div className="mb-3.5 flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Criadores em Destaque
                  </h2>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {topCreators.map((creator, index) => {
                    const isMe = creator.id === currentUserId;
                    const isFollowing = followingIds.includes(creator.id);

                    const rankBadgeStyle =
                      index === 0
                        ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700'
                        : index === 1
                        ? 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                        : index === 2
                        ? 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-700'
                        : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800';

                    return (
                      <div
                        key={creator.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${rankBadgeStyle}`}
                          >
                            {index + 1}º
                          </span>

                          <Link href={`/u/${creator.username}`} className="shrink-0">
                            {creator.avatar_url ? (
                              <img
                                src={creator.avatar_url}
                                alt={creator.full_name || creator.username}
                                className="h-10 w-10 rounded-full border border-indigo-500/30 object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 text-sm font-bold text-white">
                                {creator.username[0]?.toUpperCase()}
                              </div>
                            )}
                          </Link>

                          <div className="min-w-0">
                            <Link
                              href={`/u/${creator.username}`}
                              className="block truncate text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                            >
                              {creator.full_name || creator.username}
                            </Link>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              @{creator.username} · {creator.postsCount}{' '}
                              {creator.postsCount === 1 ? 'post' : 'posts'} ·{' '}
                              {creator.interactionsCount}{' '}
                              {creator.interactionsCount === 1 ? 'interação' : 'interações'}
                            </p>
                          </div>
                        </div>

                        {!isMe && currentUserId && (
                          <button
                            type="button"
                            onClick={() => handleToggleFollow(creator.id)}
                            disabled={togglingUserId === creator.id}
                            className={`flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                              isFollowing
                                ? 'border border-slate-300 bg-slate-100 text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                                : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/20 hover:opacity-95'
                            }`}
                          >
                            {isFollowing ? (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Seguindo</span>
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-3.5 w-3.5" />
                                <span>Seguir</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3. Posts Populares da Semana */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-orange-500" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Publicações em Destaque
                  </h2>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/90 p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
                  <button
                    type="button"
                    onClick={() => setActiveSort('trending')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activeSort === 'trending'
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>Mais Relevantes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSort('discussed')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activeSort === 'discussed'
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Mais Comentados</span>
                  </button>
                </div>
              </div>

              {popularPosts.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/65">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Ainda não há publicações suficientes para ranquear esta semana.
                  </p>
                </div>
              ) : (
                popularPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUserId={currentUserId!}
                    onPostDeleted={handlePostDeleted}
                  />
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}