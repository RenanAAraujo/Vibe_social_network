'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import PostCard from '@/components/PostCard';
import PostSkeleton from '@/components/PostSkeleton';
import FollowListModal from '@/components/FollowListModal';
import ProfileBadges from '@/components/ProfileBadges';
import ErrorRetryCard from '@/components/ErrorRetryCard';
import { useToast } from '@/context/ToastContext';
import {
  User,
  Camera,
  ArrowLeft,
  Save,
  Globe,
  Briefcase,
  Code2,
  ImagePlus,
  Pin,
  PinOff,
} from 'lucide-react';
import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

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

function normalizeExternalUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export default function ProfilePage() {
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pinningPostId, setPinningPostId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<{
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
  } | null>(null);

  const [posts, setPosts] = useState<any[]>([]);
  const [repostedPosts, setRepostedPosts] = useState<any[]>([]);
  const [savedPosts, setSavedPosts] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'mine' | 'reposts' | 'saved'>('mine');

  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const [followModalOpen, setFollowModalOpen] = useState(false);
  const [followModalTab, setFollowModalTab] = useState<'followers' | 'following'>('followers');

  const [supabase] = useState(() => createClient());
  const { showToast } = useToast();

  const loadProfileData = async () => {
    setLoading(true);
    setLoadError(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) return;

      setCurrentUserId(user.id);

      const [followersRes, followingRes] = await Promise.all([
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', user.id),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', user.id),
      ]);

      if (followersRes.error) throw followersRes.error;
      if (followingRes.error) throw followingRes.error;

      setFollowersCount(followersRes.count || 0);
      setFollowingCount(followingRes.count || 0);

      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profileError) throw profileError;

      if (profileData) {
        setProfile(profileData);
        setFullName(profileData.full_name || '');
        setBio(profileData.bio || '');
        setWebsiteUrl(profileData.website_url || '');
        setGithubUsername(profileData.github_username || '');
        setLinkedinUrl(profileData.linkedin_url || '');
        setAvatarPreview(profileData.avatar_url);
        setCoverPreview(profileData.cover_url);
      }

      const [userPostsRes, repostedRowsRes, savedRowsRes] = await Promise.all([
        supabase
          .from('posts')
          .select(POST_SELECT_QUERY)
          .eq('author_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('post_reposts')
          .select(`created_at, posts (${POST_SELECT_QUERY})`)
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('saved_posts')
          .select(`created_at, posts (${POST_SELECT_QUERY})`)
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
      ]);

      if (userPostsRes.error) throw userPostsRes.error;
      if (repostedRowsRes.error) throw repostedRowsRes.error;
      if (savedRowsRes.error) throw savedRowsRes.error;

      setPosts(userPostsRes.data || []);

      const formattedReposts = (repostedRowsRes.data || [])
        .map((row: any) => row.posts)
        .filter(Boolean);
      setRepostedPosts(formattedReposts);

      const formattedSaved = (savedRowsRes.data || [])
        .map((row: any) => row.posts)
        .filter(Boolean);
      setSavedPosts(formattedSaved);
    } catch (err) {
      console.error('Erro ao carregar perfil:', err);
      setLoadError('Não foi possível carregar as informações do seu perfil.');
      showToast('Erro ao carregar dados do perfil.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfileData();
  }, []);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) return;

    setSaving(true);
    try {
      let avatarUrl = profile?.avatar_url || null;
      let coverUrl = profile?.cover_url || null;

      if (avatarFile) {
        const fileExt = avatarFile.name.split('.').pop();
        const fileName = `${currentUserId}/avatar.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('posts')
          .upload(fileName, avatarFile, { upsert: true });

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from('posts')
          .getPublicUrl(fileName);

        avatarUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
      }

      if (coverFile) {
        const fileExt = coverFile.name.split('.').pop();
        const fileName = `${currentUserId}/cover.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('posts')
          .upload(fileName, coverFile, { upsert: true });

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from('posts')
          .getPublicUrl(fileName);

        coverUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
      }

      const cleanGithub = githubUsername
        .trim()
        .replace(/^@/, '')
        .replace(/^https?:\/\/github\.com\//i, '');

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          bio: bio.trim() || null,
          avatar_url: avatarUrl,
          cover_url: coverUrl,
          website_url: websiteUrl.trim() ? normalizeExternalUrl(websiteUrl) : null,
          github_username: cleanGithub || null,
          linkedin_url: linkedinUrl.trim() ? normalizeExternalUrl(linkedinUrl) : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentUserId);

      if (updateError) throw updateError;

      setAvatarFile(null);
      setCoverFile(null);
      showToast('Perfil atualizado com sucesso!', 'success');
      loadProfileData();
    } catch (err: any) {
      showToast(err.message || 'Erro ao atualizar perfil.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePinPost = async (postId: string) => {
    if (!currentUserId || !profile || pinningPostId) return;

    const isCurrentlyPinned = profile.pinned_post_id === postId;
    const nextPinnedId = isCurrentlyPinned ? null : postId;

    setPinningPostId(postId);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ pinned_post_id: nextPinnedId })
        .eq('id', currentUserId);

      if (error) throw error;

      setProfile((prev) => (prev ? { ...prev, pinned_post_id: nextPinnedId } : prev));
      showToast(
        nextPinnedId
          ? 'Publicação fixada no topo do seu perfil!'
          : 'Publicação desfixada do perfil.',
        'success'
      );
    } catch (err) {
      console.error('Erro ao fixar publicação:', err);
      showToast('Não foi possível atualizar a publicação fixada.', 'error');
    } finally {
      setPinningPostId(null);
    }
  };

  const handlePostDeleted = (deletedPostId: string) => {
    setPosts((prev) => prev.filter((post) => post.id !== deletedPostId));
    setRepostedPosts((prev) => prev.filter((post) => post.id !== deletedPostId));
    setSavedPosts((prev) => prev.filter((post) => post.id !== deletedPostId));
    if (profile?.pinned_post_id === deletedPostId) {
      setProfile((prev) => (prev ? { ...prev, pinned_post_id: null } : prev));
    }
  };

  const totalLikesReceived = posts.reduce(
    (acc, p) => acc + (p.post_likes?.length || 0),
    0
  );

  const pinnedPost = profile?.pinned_post_id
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
            <h1 className="text-base font-bold tracking-tight">Meu Perfil</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl p-4 pb-10">
        {loading ? (
          <div className="space-y-4">
            <div className="h-72 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/65" />
            <PostSkeleton />
            <PostSkeleton />
          </div>
        ) : loadError ? (
          <ErrorRetryCard
            title="Erro ao carregar seu perfil"
            message={loadError}
            onRetry={loadProfileData}
            retrying={loading}
          />
        ) : (
          <>
            {/* Card do Perfil com Capa */}
            <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/65">
              <div className="relative h-36 w-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 sm:h-44">
                {coverPreview && (
                  <img
                    src={coverPreview}
                    alt="Capa do perfil"
                    className="h-full w-full object-cover"
                  />
                )}
                <label
                  title="Alterar imagem de capa"
                  className="absolute bottom-3 right-3 flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-950/75 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-slate-950"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Alterar capa</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleCoverChange}
                  />
                </label>
              </div>

              <form onSubmit={handleUpdateProfile} className="p-6 pt-0">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="flex items-end gap-4">
                    <div className="relative -mt-12 shrink-0">
                      {avatarPreview ? (
                        <img
                          src={avatarPreview}
                          alt="Avatar"
                          className="h-24 w-24 rounded-full border-4 border-white object-cover shadow-md dark:border-slate-900"
                        />
                      ) : (
                        <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white bg-gradient-to-tr from-indigo-600 to-violet-600 text-2xl font-bold text-white shadow-md dark:border-slate-900">
                          {profile?.username?.[0]?.toUpperCase() || <User />}
                        </div>
                      )}
                      <label
                        title="Alterar foto de perfil"
                        className="absolute bottom-0 right-0 cursor-pointer rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 p-1.5 text-white shadow-md transition hover:scale-105"
                      >
                        <Camera className="h-4 w-4" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleAvatarChange}
                        />
                      </label>
                    </div>

                    <div className="pt-3">
                      <h2 className="text-xl font-bold">
                        {profile?.full_name || profile?.username}
                      </h2>
                      <p className="text-sm text-slate-500">@{profile?.username}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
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

                <ProfileBadges
                  createdAt={profile?.created_at}
                  postsCount={posts.length}
                  followersCount={followersCount}
                  totalLikesReceived={totalLikesReceived}
                />

                <div className="mt-5 space-y-3.5 border-t border-slate-100 pt-4 dark:border-slate-800/80">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Nome completo
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/60 dark:text-white dark:focus:bg-slate-950"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Bio / Descrição
                    </label>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Conte um pouco sobre você..."
                      rows={2}
                      className="mt-1 w-full resize-none rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/60 dark:text-white dark:focus:bg-slate-950"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                        <Globe className="h-3.5 w-3.5 text-indigo-500" />
                        Site / Portfólio
                      </label>
                      <input
                        type="text"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        placeholder="https://seusite.com"
                        className="mt-1 w-full rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 text-xs transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/60 dark:text-white dark:focus:bg-slate-950"
                      />
                    </div>

                    <div>
                      <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                        <Code2 className="h-3.5 w-3.5" />
                        Usuário GitHub
                      </label>
                      <input
                        type="text"
                        value={githubUsername}
                        onChange={(e) => setGithubUsername(e.target.value)}
                        placeholder="seu-usuario"
                        className="mt-1 w-full rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 text-xs transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/60 dark:text-white dark:focus:bg-slate-950"
                      />
                    </div>

                    <div>
                      <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                        <Briefcase className="h-3.5 w-3.5 text-sky-500" />
                        LinkedIn (URL)
                      </label>
                      <input
                        type="text"
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                        placeholder="linkedin.com/in/voce"
                        className="mt-1 w-full rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 text-xs transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/60 dark:text-white dark:focus:bg-slate-950"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:opacity-95 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </form>
            </div>

            {/* Publicação Fixada em Destaque */}
            {pinnedPost && (
              <section className="mb-6 rounded-2xl border border-indigo-300/80 bg-indigo-50/40 p-3 shadow-sm dark:border-indigo-500/35 dark:bg-indigo-950/20">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    <Pin className="h-3.5 w-3.5" />
                    Publicação fixada
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTogglePinPost(pinnedPost.id)}
                    disabled={pinningPostId === pinnedPost.id}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-white hover:text-red-600 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-red-400"
                  >
                    <PinOff className="h-3 w-3" />
                    <span>Desfixar</span>
                  </button>
                </div>
                <PostCard
                  post={pinnedPost}
                  currentUserId={currentUserId!}
                  onPostDeleted={handlePostDeleted}
                />
              </section>
            )}

            {/* Abas Segmentadas: Minhas Publicações, Reposts e Salvos */}
            <div className="mb-4 flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
              <button
                type="button"
                onClick={() => setActiveTab('mine')}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                  activeTab === 'mine'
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
              <button
                type="button"
                onClick={() => setActiveTab('saved')}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                  activeTab === 'saved'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60'
                }`}
              >
                Salvos ({savedPosts.length})
              </button>
            </div>

            {activeTab === 'mine' &&
              (posts.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/65">
                  <p className="text-sm text-slate-500">
                    Você ainda não fez nenhuma publicação.
                  </p>
                </div>
              ) : (
                posts.map((post) => {
                  const isPinned = profile?.pinned_post_id === post.id;
                  return (
                    <div key={post.id} className="relative">
                      <div className="mb-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleTogglePinPost(post.id)}
                          disabled={pinningPostId === post.id}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                            isPinned
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                              : 'text-slate-500 hover:bg-slate-200/70 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-indigo-400'
                          }`}
                        >
                          <Pin className="h-3 w-3" />
                          <span>{isPinned ? 'Fixada no perfil' : 'Fixar no perfil'}</span>
                        </button>
                      </div>
                      <PostCard
                        post={post}
                        currentUserId={currentUserId!}
                        onPostDeleted={handlePostDeleted}
                      />
                    </div>
                  );
                })
              ))}

            {activeTab === 'reposts' &&
              (repostedPosts.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/65">
                  <p className="text-sm text-slate-500">
                    Você ainda não repostou nenhuma publicação.
                  </p>
                </div>
              ) : (
                repostedPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUserId={currentUserId!}
                    repostedByLabel="Você repostou"
                    onPostDeleted={handlePostDeleted}
                  />
                ))
              ))}

            {activeTab === 'saved' &&
              (savedPosts.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/65">
                  <p className="text-sm text-slate-500">
                    Você ainda não salvou nenhuma publicação.
                  </p>
                </div>
              ) : (
                savedPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUserId={currentUserId!}
                    onPostDeleted={handlePostDeleted}
                  />
                ))
              ))}
          </>
        )}
      </main>

      {currentUserId && (
        <FollowListModal
          userId={currentUserId}
          initialTab={followModalTab}
          isOpen={followModalOpen}
          onClose={() => setFollowModalOpen(false)}
        />
      )}
    </div>
  );
}