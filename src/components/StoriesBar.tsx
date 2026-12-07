'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/context/ToastContext';
import {
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  Send,
  Loader2,
  Heart,
} from 'lucide-react';

interface StoryItem {
  id: string;
  author_id: string;
  image_url: string;
  caption: string | null;
  created_at: string;
  expires_at: string;
  profiles: {
    full_name: string | null;
    username: string;
    avatar_url: string | null;
  };
  story_views: { viewer_id: string }[];
  story_likes?: { user_id: string }[];
}

interface UserStoryGroup {
  authorId: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
  stories: StoryItem[];
  hasUnviewed: boolean;
}

function formatStoryTime(dateString: string) {
  const diffSeconds = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (diffSeconds < 60) return 'agora';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m`;
  return `${Math.floor(diffSeconds / 3600)}h`;
}

export default function StoriesBar({ currentUserId }: { currentUserId: string }) {
  const supabase = createClient();
  const { showToast } = useToast();

  const [groups, setGroups] = useState<UserStoryGroup[]>([]);
  const [currentUserProfile, setCurrentUserProfile] = useState<{
    username: string;
    avatar_url: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  // Estados para criar novo story
  const [createFile, setCreateFile] = useState<File | null>(null);
  const [createPreview, setCreatePreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Estados do Visualizador (Story Viewer)
  const [activeGroupIndex, setActiveGroupIndex] = useState<number | null>(null);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  // Estados para responder ao story e pausar timer ao digitar
  const [storyReply, setStoryReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const loadStories = async () => {
    const [profileRes, storiesRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('username, avatar_url')
        .eq('id', currentUserId)
        .single(),
      supabase
        .from('stories')
        .select(`
          id,
          author_id,
          image_url,
          caption,
          created_at,
          expires_at,
          profiles!stories_author_id_fkey (full_name, username, avatar_url),
          story_views (viewer_id),
          story_likes (user_id)
        `)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: true }),
    ]);

    if (profileRes.data) {
      setCurrentUserProfile(profileRes.data);
    }

    const rawStories = (storiesRes.data || []) as unknown as StoryItem[];

    const map = new Map<string, UserStoryGroup>();
    for (const story of rawStories) {
      const isViewedByMe =
        story.author_id === currentUserId ||
        (story.story_views || []).some((v) => v.viewer_id === currentUserId);

      const existing = map.get(story.author_id);
      if (existing) {
        existing.stories.push(story);
        if (!isViewedByMe) existing.hasUnviewed = true;
      } else {
        map.set(story.author_id, {
          authorId: story.author_id,
          username: story.profiles?.username || 'usuario',
          fullName: story.profiles?.full_name || null,
          avatarUrl: story.profiles?.avatar_url || null,
          stories: [story],
          hasUnviewed: !isViewedByMe,
        });
      }
    }

    const sortedGroups = Array.from(map.values()).sort((a, b) => {
      if (a.authorId === currentUserId) return -1;
      if (b.authorId === currentUserId) return 1;
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      return 0;
    });

    setGroups(sortedGroups);
    setLoading(false);
  };

  useEffect(() => {
    if (currentUserId) {
      loadStories();
    }
  }, [currentUserId]);

  // --- CRIAÇÃO DE STORY ---

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Selecione apenas arquivos de imagem.', 'error');
      return;
    }

    setCreateFile(file);
    setCreatePreview(URL.createObjectURL(file));
    e.target.value = '';
  };

  const closeCreateModal = () => {
    setCreateFile(null);
    setCreatePreview(null);
    setCaption('');
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createFile || uploading) return;

    setUploading(true);
    try {
      const fileExt = createFile.name.split('.').pop();
      const filePath = `stories/${currentUserId}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('posts')
        .upload(filePath, createFile);

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('posts')
        .getPublicUrl(filePath);

      const { error: insertError } = await supabase.from('stories').insert({
        author_id: currentUserId,
        image_url: publicUrlData.publicUrl,
        caption: caption.trim() || null,
      });

      if (insertError) throw insertError;

      showToast('Story publicado por 24 horas!', 'success');
      closeCreateModal();
      await loadStories();
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Erro ao publicar story.', 'error');
    } finally {
      setUploading(false);
    }
  };

  // --- VISUALIZADOR (STORY VIEWER) ---

  const activeGroup = activeGroupIndex !== null ? groups[activeGroupIndex] : null;
  const activeStory = activeGroup ? activeGroup.stories[activeStoryIndex] : null;

  useEffect(() => {
    setStoryReply('');
    setIsPaused(false);
  }, [activeStory?.id]);

  // Marca como visualizado ao abrir um story de outra pessoa
  useEffect(() => {
    if (!activeStory || !currentUserId) return;
    if (activeStory.author_id === currentUserId) return;

    const alreadyViewed = activeStory.story_views?.some((v) => v.viewer_id === currentUserId);
    if (!alreadyViewed) {
      supabase
        .from('story_views')
        .insert({ story_id: activeStory.id, viewer_id: currentUserId })
        .then(() => {
          setGroups((prev) =>
            prev.map((g) => {
              if (g.authorId !== activeStory.author_id) return g;
              const updatedStories = g.stories.map((s) =>
                s.id === activeStory.id
                  ? { ...s, story_views: [...(s.story_views || []), { viewer_id: currentUserId }] }
                  : s
              );
              const stillHasUnviewed = updatedStories.some(
                (s) => !s.story_views?.some((v) => v.viewer_id === currentUserId)
              );
              return { ...g, stories: updatedStories, hasUnviewed: stillHasUnviewed };
            })
          );
        });
    }
  }, [activeStory?.id, currentUserId]);

  // Timer automático de 5 segundos (pausável ao digitar resposta)
  useEffect(() => {
    if (activeGroupIndex === null || !activeStory || isPaused) return;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          goNextStory();
          return 0;
        }
        return prev + 2;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [activeGroupIndex, activeStoryIndex, isPaused]);

  const openGroup = (index: number) => {
    const group = groups[index];
    const firstUnviewedIdx = group.stories.findIndex(
      (s) =>
        s.author_id !== currentUserId &&
        !(s.story_views || []).some((v) => v.viewer_id === currentUserId)
    );
    setActiveGroupIndex(index);
    setActiveStoryIndex(firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0);
    setProgress(0);
  };

  const closeViewer = () => {
    setActiveGroupIndex(null);
    setActiveStoryIndex(0);
    setProgress(0);
    setStoryReply('');
    setIsPaused(false);
  };

  const goNextStory = () => {
    if (activeGroupIndex === null || !activeGroup) return;

    if (activeStoryIndex < activeGroup.stories.length - 1) {
      setActiveStoryIndex((prev) => prev + 1);
      setProgress(0);
    } else if (activeGroupIndex < groups.length - 1) {
      setActiveGroupIndex((prev) => (prev !== null ? prev + 1 : null));
      setActiveStoryIndex(0);
      setProgress(0);
    } else {
      closeViewer();
    }
  };

  const goPrevStory = () => {
    if (activeGroupIndex === null) return;

    if (activeStoryIndex > 0) {
      setActiveStoryIndex((prev) => prev - 1);
      setProgress(0);
    } else if (activeGroupIndex > 0) {
      const prevGroupIdx = activeGroupIndex - 1;
      setActiveGroupIndex(prevGroupIdx);
      setActiveStoryIndex(groups[prevGroupIdx].stories.length - 1);
      setProgress(0);
    }
  };

  // --- CURTIR E RESPONDER STORY ---

  const toggleStoryLike = async () => {
    if (!activeStory || !currentUserId) return;

    const currentLikes = activeStory.story_likes || [];
    const hasLiked = currentLikes.some((l) => l.user_id === currentUserId);

    // Atualização otimista no estado
    setGroups((prev) =>
      prev.map((g) => {
        if (g.authorId !== activeStory.author_id) return g;
        return {
          ...g,
          stories: g.stories.map((s) => {
            if (s.id !== activeStory.id) return s;
            return {
              ...s,
              story_likes: hasLiked
                ? currentLikes.filter((l) => l.user_id !== currentUserId)
                : [...currentLikes, { user_id: currentUserId }],
            };
          }),
        };
      })
    );

    if (hasLiked) {
      await supabase
        .from('story_likes')
        .delete()
        .eq('story_id', activeStory.id)
        .eq('user_id', currentUserId);
    } else {
      await supabase
        .from('story_likes')
        .insert({ story_id: activeStory.id, user_id: currentUserId });
    }
  };

  const handleSendStoryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyReply.trim() || !activeStory || !currentUserId || sendingReply) return;

    setSendingReply(true);
    const replyContent = `Respondeu ao seu story${
      activeStory.caption ? ` ("${activeStory.caption}")` : ''
    }: ${storyReply.trim()}`;

    const { error } = await supabase.from('messages').insert({
      sender_id: currentUserId,
      recipient_id: activeStory.author_id,
      content: replyContent,
    });

    if (!error) {
      showToast(`Resposta enviada para @${activeGroup?.username}!`, 'success');
      setStoryReply('');
      setIsPaused(false);
    } else {
      showToast('Erro ao enviar resposta.', 'error');
    }
    setSendingReply(false);
  };

  const handleDeleteStory = async (story: StoryItem) => {
    if (!window.confirm('Excluir este story agora?')) return;

    const pathParts = story.image_url.split('/posts/');
    if (pathParts.length > 1) {
      await supabase.storage.from('posts').remove([pathParts[1]]);
    }

    const { error } = await supabase
      .from('stories')
      .delete()
      .eq('id', story.id)
      .eq('author_id', currentUserId);

    if (!error) {
      showToast('Story excluído.', 'success');
      closeViewer();
      await loadStories();
    } else {
      showToast('Erro ao excluir story.', 'error');
    }
  };

  const myGroupIndex = groups.findIndex((g) => g.authorId === currentUserId);
  const myGroup = myGroupIndex >= 0 ? groups[myGroupIndex] : null;
  const otherGroups = groups
    .map((g, idx) => ({ group: g, originalIndex: idx }))
    .filter(({ group }) => group.authorId !== currentUserId);

  const isOwnStory = activeStory?.author_id === currentUserId;
  const storyLikesList = activeStory?.story_likes || [];
  const hasLikedActiveStory = storyLikesList.some((l) => l.user_id === currentUserId);

  return (
    <>
      {/* Carrossel Horizontal de Stories */}
      <div className="mb-4 rounded-lg bg-white p-3 shadow dark:bg-gray-800">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileSelect}
        />

        <div className="flex items-center gap-4 overflow-x-auto pb-1">
          {/* Bolha do Próprio Usuário */}
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (myGroup) {
                    openGroup(myGroupIndex);
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className={`block rounded-full p-0.5 transition ${
                  myGroup
                    ? 'bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500'
                    : 'border-2 border-dashed border-gray-300 dark:border-gray-600'
                }`}
              >
                <div className="rounded-full bg-white p-0.5 dark:bg-gray-800">
                  {currentUserProfile?.avatar_url ? (
                    <img
                      src={currentUserProfile.avatar_url}
                      alt="Seu story"
                      className="h-14 w-14 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-500 text-base font-bold text-white">
                      {currentUserProfile?.username?.[0]?.toUpperCase() || '+'}
                    </div>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Adicionar story"
                className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white ring-2 ring-white hover:bg-indigo-700 dark:ring-gray-800"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="w-16 truncate text-center text-[11px] font-medium text-gray-600 dark:text-gray-300">
              Seu story
            </span>
          </div>

          {/* Skeletons enquanto carrega */}
          {loading &&
            [1, 2, 3, 4].map((n) => (
              <div key={n} className="flex shrink-0 animate-pulse flex-col items-center gap-1.5">
                <div className="h-16 w-16 rounded-full bg-gray-200 dark:bg-gray-700" />
                <div className="h-2.5 w-12 rounded bg-gray-200 dark:bg-gray-700" />
              </div>
            ))}

          {/* Stories de Outros Usuários */}
          {!loading &&
            otherGroups.map(({ group, originalIndex }) => (
              <button
                key={group.authorId}
                type="button"
                onClick={() => openGroup(originalIndex)}
                className="flex shrink-0 flex-col items-center gap-1.5"
              >
                <div
                  className={`rounded-full p-0.5 transition ${
                    group.hasUnviewed
                      ? 'bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500'
                      : 'bg-gray-300 dark:bg-gray-600'
                  }`}
                >
                  <div className="rounded-full bg-white p-0.5 dark:bg-gray-800">
                    {group.avatarUrl ? (
                      <img
                        src={group.avatarUrl}
                        alt={group.username}
                        className="h-14 w-14 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-500 text-base font-bold text-white">
                        {group.username[0]?.toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>
                <span className="w-16 truncate text-center text-[11px] text-gray-700 dark:text-gray-300">
                  {group.username}
                </span>
              </button>
            ))}
        </div>
      </div>

      {/* Modal de Criação de Story */}
      {createPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">Novo Story (24h)</h3>
              <button
                type="button"
                onClick={closeCreateModal}
                className="rounded-full p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handlePublishStory}>
              <div className="relative flex max-h-96 items-center justify-center bg-black">
                <img
                  src={createPreview}
                  alt="Preview do story"
                  className="max-h-96 w-full object-contain"
                />
              </div>

              <div className="space-y-3 p-4">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={120}
                  placeholder="Adicione uma legenda opcional..."
                  className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-900 focus:border-indigo-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeCreateModal}
                    disabled={uploading}
                    className="rounded-md px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={uploading}
                    className="flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Publicando...
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        Compartilhar
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Visualizador em Tela Cheia (Story Viewer) */}
      {activeGroup && activeStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-2 sm:p-4">
          <div className="relative flex h-full max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-gray-900 shadow-2xl">
            {/* Barras de Progresso no Topo */}
            <div className="absolute left-0 right-0 top-0 z-20 flex gap-1 p-3">
              {activeGroup.stories.map((s, idx) => {
                let width = '0%';
                if (idx < activeStoryIndex) width = '100%';
                else if (idx === activeStoryIndex) width = `${progress}%`;

                return (
                  <div
                    key={s.id}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
                  >
                    <div
                      className="h-full bg-white transition-all duration-100 ease-linear"
                      style={{ width }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Cabeçalho do Autor do Story */}
            <div className="absolute left-0 right-0 top-5 z-20 flex items-center justify-between px-4 py-2">
              <Link
                href={`/u/${activeGroup.username}`}
                onClick={closeViewer}
                className="flex items-center gap-2.5 text-white drop-shadow"
              >
                {activeGroup.avatarUrl ? (
                  <img
                    src={activeGroup.avatarUrl}
                    alt={activeGroup.username}
                    className="h-8 w-8 rounded-full border border-white/50 object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500 text-xs font-bold text-white">
                    {activeGroup.username[0]?.toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold leading-tight">
                    {activeGroup.fullName || activeGroup.username}
                  </p>
                  <p className="text-[10px] text-gray-200">
                    @{activeGroup.username} · {formatStoryTime(activeStory.created_at)}
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-2">
                {isOwnStory && (
                  <button
                    type="button"
                    onClick={() => handleDeleteStory(activeStory)}
                    title="Excluir story"
                    className="rounded-full bg-black/40 p-1.5 text-white transition hover:bg-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeViewer}
                  title="Fechar"
                  className="rounded-full bg-black/40 p-1.5 text-white transition hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Imagem do Story + Áreas Clicáveis Esquerda/Direita */}
            <div className="relative flex flex-1 items-center justify-center bg-black">
              <img
                src={activeStory.image_url}
                alt="Story"
                className="max-h-full w-full object-contain"
              />

              <button
                type="button"
                onClick={goPrevStory}
                aria-label="Anterior"
                className="absolute inset-y-16 left-0 z-10 w-1/3 cursor-pointer focus:outline-none"
              />

              <button
                type="button"
                onClick={goNextStory}
                aria-label="Próximo"
                className="absolute inset-y-16 right-0 z-10 w-2/3 cursor-pointer focus:outline-none"
              />

              {(activeGroupIndex! > 0 || activeStoryIndex > 0) && (
                <button
                  type="button"
                  onClick={goPrevStory}
                  className="absolute left-2 z-20 hidden rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70 sm:block"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
              <button
                type="button"
                onClick={goNextStory}
                className="absolute right-2 z-20 hidden rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70 sm:block"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Rodapé: Legenda, Estatísticas (se for autor) ou Responder/Curtir */}
            <div className="z-20 bg-gradient-to-t from-black via-black/90 to-transparent px-4 py-3 text-white">
              {activeStory.caption && (
                <p className="mb-2.5 text-center text-xs text-gray-100">{activeStory.caption}</p>
              )}

              {isOwnStory ? (
                <div className="flex items-center justify-center gap-5 text-[11px] text-gray-300">
                  <div className="flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {(activeStory.story_views || []).length}{' '}
                      {(activeStory.story_views || []).length === 1
                        ? 'visualização'
                        : 'visualizações'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Heart className="h-3.5 w-3.5 fill-red-500 text-red-500" />
                    <span>
                      {storyLikesList.length}{' '}
                      {storyLikesList.length === 1 ? 'curtida' : 'curtidas'}
                    </span>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSendStoryReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={storyReply}
                    onFocus={() => setIsPaused(true)}
                    onBlur={() => {
                      if (!storyReply.trim()) setIsPaused(false);
                    }}
                    onChange={(e) => setStoryReply(e.target.value)}
                    placeholder={`Responder para @${activeGroup.username}...`}
                    className="flex-1 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs text-white placeholder-gray-300 backdrop-blur-xs focus:border-white focus:bg-white/15 focus:outline-none"
                  />

                  {storyReply.trim() && (
                    <button
                      type="submit"
                      disabled={sendingReply}
                      title="Enviar resposta"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={toggleStoryLike}
                    title={hasLikedActiveStory ? 'Descurtir story' : 'Curtir story'}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
                  >
                    <Heart
                      className={`h-4 w-4 transition-transform active:scale-125 ${
                        hasLikedActiveStory
                          ? 'fill-red-500 text-red-500'
                          : 'text-white'
                      }`}
                    />
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}