'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import PostCard from '@/components/PostCard';
import FollowListModal from '@/components/FollowListModal';
import ProfileBadges from '@/components/ProfileBadges';
import {
  User,
  ArrowLeft,
  Edit3,
  UserPlus,
  UserCheck,
  MessageSquare,
  Globe,
  Briefcase,
  Code2,
  Pin,
} from 'lucide-react';
import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

interface PublicProfile {
  id: string;
  full_name: string;
  username: string;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string | null;
  website_url: string | null;
  github_username: string | null;
  linkedin_url: string | null;
  pinned_post_id: string | null;
  created_at?: string | null;
}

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

export default function PublicProfilePage() {
  const params = useParams();
  const username = decodeURIComponent(params.username as string);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [repostedPosts, setRepostedPosts] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'posts' | 'reposts'>('posts');

  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [togglingFollow, setTogglingFollow] = useState(false);

  const [followModalOpen, setFollowModalOpen] = useState(false);
  const [followModalTab, setFollowModalTab] = useState<'followers' | 'following'>('followers');

  const [supabase] = useState(() => createClient());

  useEffect(() => {
    const loadPublicProfile = async () => {
      setLoading(true);
      setNotFound(false);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          setCurrentUserId(user.id);
        }

        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select(
            'id, full_name, username, avatar_url, cover_url, bio, website_url, github_username, linkedin_url, pinned_post_id, created_at'
          )
          .eq('username', username)
          .single();

        if (profileError || !profileData) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        setProfile(profileData);

        const [followersRes, followingRes] = await Promise.all([
          supabase
            .from('follows')
            .select('*', { count: 'exact', head: true })
            .eq('following_id', profileData.id),
          supabase
            .from('follows')
            .select('*', { count: 'exact', head: true })
            .eq('follower_id', profileData.id),
        ]);

        setFollowersCount(followersRes.count || 0);
        setFollowingCount(followingRes.count || 0);

        if (user && user.id !== profileData.id) {
          const { data: followRelation } = await supabase
            .from('follows')
            .select('follower_id')
            .eq('follower_id', user.id)
            .eq('following_id', profileData.id)
            .maybeSingle();

          setIsFollowing(Boolean(followRelation));
        }

        const [userPostsRes, repostedRowsRes] = await Promise.all([
          supabase
            .from('posts')
            .select(POST_SELECT_QUERY)
            .eq('author_id', profileData.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('post_reposts')
            .select(`created_at, posts (${POST_SELECT_QUERY})`)
            .eq('user_id', profileData.id)
            .order('created_at', { ascending: false }),
        ]);

        setPosts(userPostsRes.data || []);

        const formattedReposts = (repostedRowsRes.data || [])
          .map((row: any) => row.posts)
          .filter(Boolean);
        setRepostedPosts(formattedReposts);
      } catch (err) {
        console.error('Erro ao carregar perfil público:', err);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };

    if (username) {
      loadPublicProfile();
    }
  }, [username, supabase]);

  const handleToggleFollow = async () => {
    if (!currentUserId || !profile || togglingFollow) return;

    setTogglingFollow(true);
    try {
      if (isFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId)
          .eq('following_id', profile.id);

        if (error) throw error;
        setIsFollowing(false);
        setFollowersCount((prev) => Math.max(0, prev - 1));
      } else {
        const { error } = await supabase
          .from('follows')
          .insert({ follower_id: currentUserId, following_id: profile.id });

        if (error) throw error;
        setIsFollowing(true);
        setFollowersCount((prev) => prev + 1);
      }
    } catch (err) {
      console.error('Erro ao alterar status de seguir:', err);
      alert('Não foi possível concluir a ação.');
    } finally {
      setTogglingFollow(false);
    }
  };

  const handlePostDeleted = (deletedPostId: string) => {
    setPosts((prev) => prev.filter((post) => post.id !== deletedPostId));
    setRepostedPosts((prev) => prev.filter((post) => post.id !== deletedPostId));
    if (profile?.pinned_post_id === deletedPostId) {
      setProfile((prev) => (prev ? { ...prev, pinned_post_id: null } : prev));
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 pt-10 text-center text-sm text-slate-500 dark:bg-[#090d16]">
        Carregando perfil...
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/65">
          <h2 className="mb-2 text-lg font-bold">Usuário não encontrado</h2>
          <p className="mb-4 text-sm text-slate-500">
            O perfil <span className="font-semibold">@{username}</span> não existe ou foi removido.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar ao Feed
          </Link>
        </div>
      </div>
    );
  }

  const isOwnProfile = currentUserId === profile.id;
  const totalLikesReceived = posts.reduce(
    (acc, p) => acc + (p.post_likes?.length || 0),
    0
  );

  const pinnedPost = profile.pinned_post_id
    ? posts.find((p) => p.id === profile.pinned_post_id) || null
    : null;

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
            <h1 className="text-base font-bold tracking-tight">@{profile.username}</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl p-4 pb-10">
        {/* Card de Informações Públicas com Capa */}
        <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/65">
          <div className="h-36 w-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 sm:h-44">
            {profile.cover_url && (
              <img
                src={profile.cover_url}
                alt={`Capa de ${profile.username}`}
                className="h-full w-full object-cover"
              />
            )}
          </div>

          <div className="p-6 pt-0">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <div className="-mt-12 shrink-0">
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name || profile.username}
                      className="h-24 w-24 rounded-full border-4 border-white object-cover shadow-md dark:border-slate-900"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white bg-gradient-to-tr from-indigo-600 to-violet-600 text-2xl font-bold text-white shadow-md dark:border-slate-900">
                      {profile.username?.[0]?.toUpperCase() || <User />}
                    </div>
                  )}
                </div>

                <div className="pt-3">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {profile.full_name || profile.username}
                  </h2>
                  <p className="text-sm text-slate-500">@{profile.username}</p>

                  {/* Contadores Clicáveis de Seguidores e Seguindo */}
                  <div className="mt-1.5 flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => {
                        setFollowModalTab('followers');
                        setFollowModalOpen(true);
                      }}
                      className="hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                    >
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {followersCount}
                      </strong>{' '}
                      {followersCount === 1 ? 'seguidor' : 'seguidores'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFollowModalTab('following');
                        setFollowModalOpen(true);
                      }}
                      className="hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                    >
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {followingCount}
                      </strong>{' '}
                      seguindo
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                {isOwnProfile ? (
                  <Link
                    href="/profile"
                    className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar Perfil
                  </Link>
                ) : (
                  currentUserId && (
                    <>
                      <button
                        onClick={handleToggleFollow}
                        disabled={togglingFollow}
                        className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                          isFollowing
                            ? 'border border-slate-300 bg-slate-100 text-slate-800 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20 hover:opacity-95'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="h-4 w-4" />
                            Seguindo
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-4 w-4" />
                            Seguir
                          </>
                        )}
                      </button>

                      <Link
                        href={`/messages?user=${profile.username}`}
                        className="flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <MessageSquare className="h-4 w-4" />
                        Mensagem
                      </Link>
                    </>
                  )
                )}
              </div>
            </div>

            {/* Selos / Conquistas Dinâmicos */}
            <ProfileBadges
              createdAt={profile.created_at}
              postsCount={posts.length}
              followersCount={followersCount}
              totalLikesReceived={totalLikesReceived}
            />

            {/* Bio */}
            {profile.bio && (
              <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                {profile.bio}
              </p>
            )}

            {/* Links Externos (Portfólio, GitHub, LinkedIn) */}
            {(profile.website_url || profile.github_username || profile.linkedin_url) && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800/80">
                {profile.website_url && (
                  <a
                    href={profile.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:text-indigo-400"
                  >
                    <Globe className="h-3.5 w-3.5 text-indigo-500" />
                    <span>
                      {profile.website_url
                        .replace(/^https?:\/\/(www\.)?/i, '')
                        .replace(/\/$/, '')}
                    </span>
                  </a>
                )}

                {profile.github_username && (
                  <a
                    href={`https://github.com/${profile.github_username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>{profile.github_username}</span>
                  </a>
                )}

                {profile.linkedin_url && (
                  <a
                    href={profile.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-sky-400 hover:text-sky-600 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:text-sky-400"
                  >
                    <Briefcase className="h-3.5 w-3.5 text-sky-500" />
                    <span>LinkedIn</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Publicação Fixada em Destaque */}
        {pinnedPost && (
          <section className="mb-6 rounded-2xl border border-indigo-300/80 bg-indigo-50/40 p-3 shadow-sm dark:border-indigo-500/35 dark:bg-indigo-950/20">
            <div className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold text-indigo-700 dark:text-indigo-300">
              <Pin className="h-3.5 w-3.5" />
              <span>Publicação fixada</span>
            </div>
            <PostCard
              post={pinnedPost}
              currentUserId={currentUserId!}
              onPostDeleted={handlePostDeleted}
            />
          </section>
        )}

        {/* Abas Segmentadas: Publicações e Reposts */}
        <div className="mb-4 flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === 'posts'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60'
            }`}
          >
            Publicações ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reposts')}
            className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === 'reposts'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60'
            }`}
          >
            Reposts ({repostedPosts.length})
          </button>
        </div>

        {activeTab === 'posts' ? (
          posts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/65">
              <p className="text-sm text-slate-500">
                Este usuário ainda não fez nenhuma publicação.
              </p>
            </div>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId!}
                onPostDeleted={handlePostDeleted}
              />
            ))
          )
        ) : repostedPosts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/65">
            <p className="text-sm text-slate-500">
              Este usuário ainda não repostou nenhuma publicação.
            </p>
          </div>
        ) : (
          repostedPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId!}
              repostedByLabel={
                isOwnProfile
                  ? 'Você repostou'
                  : `Repostado por ${profile.full_name || `@${profile.username}`}`
              }
              onPostDeleted={handlePostDeleted}
            />
          ))
        )}
      </main>

      <FollowListModal
        userId={profile.id}
        initialTab={followModalTab}
        isOpen={followModalOpen}
        onClose={() => setFollowModalOpen(false)}
      />
    </div>
  );
}