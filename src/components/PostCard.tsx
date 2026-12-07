'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/context/ToastContext';
import { renderRichText } from '@/lib/renderMentions';
import LinkPreviewCard from '@/components/LinkPreviewCard';
import {
  Heart,
  MessageSquare,
  Pencil,
  Trash2,
  Check,
  X,
  Share2,
  CornerDownRight,
  Bookmark,
  CheckCircle2,
  Repeat2,
  ZoomIn,
  Send
} from 'lucide-react';


const POST_REACTIONS = [
  { emoji: '❤️', label: 'Amei' },
  { emoji: '🔥', label: 'Incrível' },
  { emoji: '😂', label: 'Haha' },
  { emoji: '👏', label: 'Parabéns' },
  { emoji: '😮', label: 'Uau' },
];

interface CommentItem {
  id: string;
  body: string;
  author_id: string;
  parent_id?: string | null;
  profiles: { username: string };
  comment_likes?: { user_id: string }[];
}

interface PostProps {
  post: {
    id: string;
    author_id: string;
    content_text: string | null;
    image_url: string | null;
    created_at: string;
    profiles: {
      full_name: string;
      username: string;
      avatar_url: string | null;
    };
    post_likes: { user_id: string; reaction?: string }[];
    post_reposts?: {
      user_id: string;
      created_at?: string;
      profiles?: { full_name: string | null; username: string };
    }[];
    comments: CommentItem[];
    saved_posts?: { user_id: string }[];
    poll_options?: { id: string; option_text: string; position: number }[];
    poll_votes?: { option_id: string; user_id: string }[];
  };
  currentUserId: string;
  onPostDeleted: (postId: string) => void;
  onHashtagClick?: (tag: string) => void;
  repostedByLabel?: string | null;
}

function formatRelativeTime(dateString: string) {
  const now = new Date();
  const past = new Date(dateString);
  const diffInSeconds = Math.floor((past.getTime() - now.getTime()) / 1000);
  const absSeconds = Math.abs(diffInSeconds);

  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

  if (absSeconds < 60) return 'agora mesmo';
  if (absSeconds < 3600) return rtf.format(Math.trunc(diffInSeconds / 60), 'minute');
  if (absSeconds < 86400) return rtf.format(Math.trunc(diffInSeconds / 3600), 'hour');
  if (absSeconds < 2592000) return rtf.format(Math.trunc(diffInSeconds / 86400), 'day');

  return past.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function PostCard({
  post,
  currentUserId,
  onPostDeleted,
  onHashtagClick,
  repostedByLabel,
}: PostProps) {
  const supabase = createClient();
  const { showToast } = useToast();

  const [likes, setLikes] = useState<{ user_id: string; reaction?: string }[]>(
    post.post_likes || []
  );
  const [showReactionMenu, setShowReactionMenu] = useState(false);
  const reactionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxOpen]);

  const openReactionMenu = () => {
    if (reactionTimeoutRef.current) {
      clearTimeout(reactionTimeoutRef.current);
      reactionTimeoutRef.current = null;
    }
    setShowReactionMenu(true);
  };

  const closeReactionMenuWithDelay = () => {
    if (reactionTimeoutRef.current) {
      clearTimeout(reactionTimeoutRef.current);
    }
    reactionTimeoutRef.current = setTimeout(() => {
      setShowReactionMenu(false);
    }, 250);
  };

  const [reposts, setReposts] = useState(post.post_reposts || []);
  const hasReposted = reposts.some((r) => r.user_id === currentUserId);

  const [comments, setComments] = useState<CommentItem[]>(post.comments || []);
  const [newComment, setNewComment] = useState('');
  const [showComments, setShowComments] = useState(false);
  const [copied, setCopied] = useState(false);

  // Estados para edição e exclusão do POST
  const [postContent, setPostContent] = useState(post.content_text || '');
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editedPostText, setEditedPostText] = useState(post.content_text || '');
  const [isSavingPost, setIsSavingPost] = useState(false);
  const [isDeletingPost, setIsDeletingPost] = useState(false);

  // Estados para edição, exclusão e RESPOSTA de COMENTÁRIO
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [replyingTo, setReplyingTo] = useState<{ id: string; username: string } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);

  // Estados para salvar / favoritar o POST
  const [saves, setSaves] = useState(post.saved_posts || []);
  const hasSaved = saves.some((s) => s.user_id === currentUserId);

  // Estados e lógica da ENQUETE
  const pollOptions = [...(post.poll_options || [])].sort(
    (a, b) => a.position - b.position
  );
  const [pollVotes, setPollVotes] = useState(post.poll_votes || []);
  const userVotedOptionId = pollVotes.find((v) => v.user_id === currentUserId)?.option_id;
  const totalPollVotes = pollVotes.length;

  const userReactionObj = likes.find((l) => l.user_id === currentUserId);
  const currentReaction = userReactionObj?.reaction || null;

  const topReactionEmojis = Array.from(
    new Set(likes.map((l) => l.reaction || '❤️'))
  ).slice(0, 3);

  const isPostAuthor = post.author_id === currentUserId;
  const authorUsername = post.profiles?.username;

  // --- AÇÕES DE REAÇÃO E REPOST ---

  const handleSelectReaction = async (emoji: string) => {
    setShowReactionMenu(false);

    if (currentReaction === emoji) {
      setLikes((prev) => prev.filter((l) => l.user_id !== currentUserId));
      await supabase
        .from('post_likes')
        .delete()
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
    } else if (currentReaction) {
      setLikes((prev) =>
        prev.map((l) => (l.user_id === currentUserId ? { ...l, reaction: emoji } : l))
      );
      await supabase
        .from('post_likes')
        .update({ reaction: emoji })
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
    } else {
      setLikes((prev) => [...prev, { user_id: currentUserId, reaction: emoji }]);
      await supabase
        .from('post_likes')
        .insert({ post_id: post.id, user_id: currentUserId, reaction: emoji });
    }
  };

  const toggleRepost = async () => {
    if (hasReposted) {
      setReposts((prev) => prev.filter((r) => r.user_id !== currentUserId));
      showToast('Repost removido.', 'success');
      await supabase
        .from('post_reposts')
        .delete()
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
    } else {
      setReposts((prev) => [...prev, { user_id: currentUserId }]);
      showToast('Repostado no feed!', 'success');
      await supabase
        .from('post_reposts')
        .insert({ post_id: post.id, user_id: currentUserId });
    }
  };

  // --- AÇÕES DA ENQUETE ---

  const handleVotePoll = async (optionId: string) => {
    if (!currentUserId) return;

    if (userVotedOptionId === optionId) {
      setPollVotes((prev) => prev.filter((v) => v.user_id !== currentUserId));
      await supabase
        .from('poll_votes')
        .delete()
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
    } else if (userVotedOptionId) {
      setPollVotes((prev) =>
        prev.map((v) =>
          v.user_id === currentUserId ? { ...v, option_id: optionId } : v
        )
      );
      await supabase
        .from('poll_votes')
        .update({ option_id: optionId })
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
    } else {
      setPollVotes((prev) => [...prev, { option_id: optionId, user_id: currentUserId }]);
      await supabase
        .from('poll_votes')
        .insert({ post_id: post.id, option_id: optionId, user_id: currentUserId });
    }
  };

  // --- AÇÕES DE SALVAR ---

  const toggleSave = async () => {
    if (hasSaved) {
      setSaves(saves.filter((s) => s.user_id !== currentUserId));
      showToast('Removido dos salvos.', 'success');
      await supabase
        .from('saved_posts')
        .delete()
        .eq('post_id', post.id)
        .eq('user_id', currentUserId);
    } else {
      setSaves([...saves, { user_id: currentUserId }]);
      showToast('Publicação salva!', 'success');
      await supabase
        .from('saved_posts')
        .insert({ post_id: post.id, user_id: currentUserId });
    }
  };

  // --- AÇÕES DO POST ---

  const handleUpdatePost = async () => {
    if (!editedPostText.trim() && !post.image_url) {
      showToast('A publicação precisa ter um texto ou uma imagem.', 'error');
      return;
    }

    setIsSavingPost(true);
    const updatedText = editedPostText.trim() || null;

    const { error } = await supabase
      .from('posts')
      .update({ content_text: updatedText })
      .eq('id', post.id)
      .eq('author_id', currentUserId);

    if (!error) {
      setPostContent(updatedText || '');
      setIsEditingPost(false);
      showToast('Publicação atualizada!', 'success');
    } else {
      showToast('Erro ao atualizar a publicação.', 'error');
    }
    setIsSavingPost(false);
  };

  const handleDeletePost = async () => {
    if (isDeletingPost) return;
    if (!window.confirm('Tem certeza que deseja excluir esta publicação?')) return;

    setIsDeletingPost(true);

    try {
      if (post.image_url) {
        const pathParts = post.image_url.split('/posts/');
        if (pathParts.length > 1) {
          const filePath = pathParts[1];
          await supabase.storage.from('posts').remove([filePath]);
        }
      }

      const { error } = await supabase
        .from('posts')
        .delete()
        .eq('id', post.id)
        .eq('author_id', currentUserId);

      if (error) throw error;

      showToast('Publicação excluída.', 'success');
      onPostDeleted(post.id);
    } catch (err) {
      console.error(err);
      showToast('Erro ao excluir a publicação. Verifique as permissões.', 'error');
      setIsDeletingPost(false);
    }
  };

  // --- AÇÕES DE COMENTÁRIO ---

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    const { data: userProfile } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', currentUserId)
      .single();

    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: post.id,
        author_id: currentUserId,
        body: newComment.trim(),
        parent_id: null,
      })
      .select('id, body, author_id, parent_id')
      .single();

    if (!error && data) {
      setComments([
        ...comments,
        {
          id: data.id,
          body: data.body,
          author_id: data.author_id,
          parent_id: null,
          profiles: { username: userProfile?.username || 'você' },
          comment_likes: [],
        },
      ]);
      setNewComment('');
    } else {
      showToast('Erro ao enviar comentário.', 'error');
    }
  };

  const handleAddReply = async (e: React.FormEvent, parentCommentId: string) => {
    e.preventDefault();
    if (!replyText.trim() || isSendingReply) return;

    setIsSendingReply(true);

    const { data: userProfile } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', currentUserId)
      .single();

    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: post.id,
        author_id: currentUserId,
        body: replyText.trim(),
        parent_id: parentCommentId,
      })
      .select('id, body, author_id, parent_id')
      .single();

    if (!error && data) {
      setComments([
        ...comments,
        {
          id: data.id,
          body: data.body,
          author_id: data.author_id,
          parent_id: data.parent_id,
          profiles: { username: userProfile?.username || 'você' },
          comment_likes: [],
        },
      ]);
      setReplyText('');
      setReplyingTo(null);
    } else {
      showToast('Erro ao responder comentário.', 'error');
    }

    setIsSendingReply(false);
  };

  const toggleCommentLike = async (commentId: string) => {
    const target = comments.find((c) => c.id === commentId);
    if (!target) return;

    const currentLikes = target.comment_likes || [];
    const alreadyLiked = currentLikes.some((l) => l.user_id === currentUserId);

    setComments((prev) =>
      prev.map((c) => {
        if (c.id !== commentId) return c;
        return {
          ...c,
          comment_likes: alreadyLiked
            ? currentLikes.filter((l) => l.user_id !== currentUserId)
            : [...currentLikes, { user_id: currentUserId }],
        };
      })
    );

    if (alreadyLiked) {
      await supabase
        .from('comment_likes')
        .delete()
        .eq('comment_id', commentId)
        .eq('user_id', currentUserId);
    } else {
      await supabase
        .from('comment_likes')
        .insert({ comment_id: commentId, user_id: currentUserId });
    }
  };

  const startEditing = (comment: { id: string; body: string }) => {
    setEditingCommentId(comment.id);
    setEditingText(comment.body);
  };

  const cancelEditing = () => {
    setEditingCommentId(null);
    setEditingText('');
  };

  const handleUpdateComment = async (commentId: string) => {
    if (!editingText.trim() || isUpdating) return;

    setIsUpdating(true);
    const { error } = await supabase
      .from('comments')
      .update({ body: editingText.trim() })
      .eq('id', commentId)
      .eq('author_id', currentUserId);

    if (!error) {
      setComments(
        comments.map((c) =>
          c.id === commentId ? { ...c, body: editingText.trim() } : c
        )
      );
      setEditingCommentId(null);
      setEditingText('');
      showToast('Comentário atualizado!', 'success');
    } else {
      showToast('Erro ao atualizar comentário.', 'error');
    }
    setIsUpdating(false);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (deletingId) return;
    if (!window.confirm('Tem certeza que deseja excluir este comentário?')) return;

    setDeletingId(commentId);
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId)
      .eq('author_id', currentUserId);

    if (!error) {
      setComments(comments.filter((c) => c.id !== commentId && c.parent_id !== commentId));
      showToast('Comentário excluído.', 'success');
    } else {
      showToast('Erro ao excluir comentário.', 'error');
    }
    setDeletingId(null);
  };

  const handleCopyLink = async () => {
    const postUrl = `${window.location.origin}/post/${post.id}`;
    try {
      await navigator.clipboard.writeText(postUrl);
      setCopied(true);
      showToast('Link copiado para a área de transferência!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Erro ao copiar link:', err);
      showToast('Não foi possível copiar o link.', 'error');
    }
  };

  // Separa comentários principais das respostas
  const rootComments = comments.filter((c) => !c.parent_id);
  const getReplies = (parentId: string) => comments.filter((c) => c.parent_id === parentId);

  const renderCommentItem = (comment: CommentItem, isReply = false, rootParentId?: string) => {
    const commentLikes = comment.comment_likes || [];
    const hasLikedComment = commentLikes.some((l) => l.user_id === currentUserId);
    const targetParentId = rootParentId || comment.id;

    return (
      <div
        key={comment.id}
        className={`rounded-md bg-gray-50/80 p-2 text-xs text-gray-700 dark:bg-gray-900/50 dark:text-gray-300 ${
          isReply ? 'ml-5 border-l-2 border-indigo-200 dark:border-indigo-800' : ''
        }`}
      >
        {editingCommentId === comment.id ? (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={editingText}
              onChange={(e) => setEditingText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleUpdateComment(comment.id);
                if (e.key === 'Escape') cancelEditing();
              }}
              autoFocus
              className="flex-1 rounded border border-indigo-400 px-2 py-0.5 text-xs focus:outline-none dark:border-indigo-500 dark:bg-gray-900 dark:text-white"
            />
            <button
              onClick={() => handleUpdateComment(comment.id)}
              disabled={isUpdating}
              title="Salvar"
              className="text-green-600 hover:text-green-500 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={cancelEditing}
              title="Cancelar"
              className="text-gray-400 hover:text-red-500"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <p className="break-words">
                <Link
                  href={`/u/${comment.profiles.username}`}
                  className="font-semibold hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                >
                  @{comment.profiles.username}:
                </Link>{' '}
                {renderRichText(comment.body, onHashtagClick)}
              </p>

              {comment.author_id === currentUserId && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => startEditing(comment)}
                    title="Editar comentário"
                    className="text-gray-400 hover:text-indigo-500"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => handleDeleteComment(comment.id)}
                    disabled={deletingId === comment.id}
                    title="Excluir comentário"
                    className="text-gray-400 hover:text-red-500 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Ações do Comentário: Curtir e Responder */}
            <div className="mt-1.5 flex items-center gap-4 text-[11px] text-gray-500">
              <button
                type="button"
                onClick={() => toggleCommentLike(comment.id)}
                className={`flex items-center gap-1 transition ${
                  hasLikedComment
                    ? 'font-semibold text-red-500'
                    : 'hover:text-red-500'
                }`}
              >
                <Heart className={`h-3 w-3 ${hasLikedComment ? 'fill-red-500' : ''}`} />
                <span>{commentLikes.length > 0 ? commentLikes.length : 'Curtir'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (replyingTo?.id === comment.id) {
                    setReplyingTo(null);
                    setReplyText('');
                  } else {
                    setReplyingTo({ id: comment.id, username: comment.profiles.username });
                    setReplyText(isReply ? `@${comment.profiles.username} ` : '');
                  }
                }}
                className="flex items-center gap-1 transition hover:text-indigo-600 dark:hover:text-indigo-400"
              >
                <CornerDownRight className="h-3 w-3" />
                <span>Responder</span>
              </button>
            </div>

            {/* Campo inline de Resposta */}
            {replyingTo?.id === comment.id && (
              <form
                onSubmit={(e) => handleAddReply(e, targetParentId)}
                className="mt-2 flex gap-1.5"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Respondendo a @${comment.profiles.username}...`}
                  autoFocus
                  className="flex-1 rounded border border-gray-200 bg-white px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || isSendingReply}
                  className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Enviar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplyingTo(null);
                    setReplyText('');
                  }}
                  className="rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700"
                >
                  Cancelar
                </button>
              </form>
            )}
          </>
        )}
      </div>
    );
  };

  return (
   <article className="mb-4 rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm transition hover:border-slate-300/90 dark:border-slate-800/80 dark:bg-slate-900/65 dark:hover:border-slate-700/80">
      {/* Selo de Repost no Feed */}
      {repostedByLabel && (
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <Repeat2 className="h-3.5 w-3.5" />
          <span>{repostedByLabel}</span>
        </div>
      )}

      {/* Cabeçalho do Post */}
      <div className="mb-3 flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Link href={`/u/${authorUsername}`} className="shrink-0">
            {post.profiles?.avatar_url ? (
              <img
                src={post.profiles.avatar_url}
                alt={post.profiles.full_name || authorUsername}
                className="h-10 w-10 rounded-full border border-indigo-500/40 object-cover transition hover:opacity-80"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500 font-bold text-white transition hover:bg-indigo-600">
                {authorUsername?.[0]?.toUpperCase() || '?'}
              </div>
            )}
          </Link>

          <div>
            <Link
              href={`/u/${authorUsername}`}
              className="font-semibold text-gray-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
            >
              {post.profiles?.full_name || authorUsername}
            </Link>
            <p className="text-xs text-gray-500">
              <Link href={`/u/${authorUsername}`} className="hover:underline">
                @{authorUsername}
              </Link>{' '}
              · {formatRelativeTime(post.created_at)}
            </p>
          </div>
        </div>

        {/* Botões de ação do autor do post */}
        {isPostAuthor && !isEditingPost && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setEditedPostText(postContent);
                setIsEditingPost(true);
              }}
              title="Editar publicação"
              className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-indigo-600 dark:hover:bg-gray-700"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              onClick={handleDeletePost}
              disabled={isDeletingPost}
              title="Excluir publicação"
              className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-500 disabled:opacity-50 dark:hover:bg-gray-700"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Conteúdo do Post (Modo Visualização ou Edição) */}
      {isEditingPost ? (
        <div className="mb-3">
          <textarea
            value={editedPostText}
            onChange={(e) => setEditedPostText(e.target.value)}
            rows={3}
            placeholder="Escreva algo..."
            className="w-full resize-none rounded-md border border-indigo-400 p-2 text-sm focus:outline-none dark:border-indigo-500 dark:bg-gray-900 dark:text-white"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              onClick={() => setIsEditingPost(false)}
              disabled={isSavingPost}
              className="rounded-md px-3 py-1 text-xs text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              Cancelar
            </button>
            <button
              onClick={handleUpdatePost}
              disabled={isSavingPost}
              className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSavingPost ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      ) : (
        postContent && (
          <p className="mb-3 whitespace-pre-wrap text-sm text-gray-800 dark:text-gray-200">
            {renderRichText(postContent, onHashtagClick)}
          </p>
        )
      )}

      {/* Prévia de Link (se houver URL no texto e não estiver editando) */}
      {!isEditingPost && postContent && <LinkPreviewCard text={postContent} />}

      {/* Enquete Interativa (se o post tiver opções) */}
      {pollOptions.length > 0 && (
        <div className="mb-3 space-y-2 rounded-lg border border-gray-200 bg-gray-50/60 p-3 dark:border-gray-700 dark:bg-gray-900/40">
          {pollOptions.map((option) => {
            const optionVotes = pollVotes.filter((v) => v.option_id === option.id).length;
            const percentage =
              totalPollVotes > 0 ? Math.round((optionVotes / totalPollVotes) * 100) : 0;
            const isSelected = userVotedOptionId === option.id;
            const hasVotedAny = Boolean(userVotedOptionId);

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleVotePoll(option.id)}
                className={`relative w-full overflow-hidden rounded-md border px-3 py-2 text-left text-xs transition ${
                  isSelected
                    ? 'border-indigo-500 font-semibold text-indigo-900 dark:border-indigo-400 dark:text-white'
                    : 'border-gray-200 bg-white text-gray-800 hover:border-indigo-300 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200'
                }`}
              >
                {hasVotedAny && (
                  <div
                    className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                      isSelected
                        ? 'bg-indigo-500/20 dark:bg-indigo-500/30'
                        : 'bg-gray-200/70 dark:bg-gray-700/50'
                    }`}
                    style={{ width: `${percentage}%` }}
                  />
                )}

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    {isSelected && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    )}
                    <span>{option.option_text}</span>
                  </span>

                  {hasVotedAny && (
                    <span className="shrink-0 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                      {percentage}%
                    </span>
                  )}
                </div>
              </button>
            );
          })}

          <p className="pt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            {totalPollVotes} {totalPollVotes === 1 ? 'voto' : 'votos'}
            {userVotedOptionId ? ' · Clique novamente para remover ou trocar seu voto' : ''}
          </p>
        </div>
      )}

      {/* Imagem do Post com suporte a Lightbox */}
      {post.image_url && (
        <div
          onClick={() => setLightboxOpen(true)}
          className="group relative mb-3 cursor-zoom-in overflow-hidden rounded-md"
        >
          <img
            src={post.image_url}
            alt="Publicação"
            className="max-h-96 w-full rounded-md object-cover transition duration-300 group-hover:brightness-95"
          />
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" />
            Ampliar
          </span>
        </div>
      )}

      {/* Modal Lightbox em Tela Cheia */}
      {lightboxOpen && post.image_url && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            title="Fechar (ESC)"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white transition hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>

          <img
            src={post.image_url}
            alt="Imagem ampliada"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Barra de Reações, Comentários, Repost, Salvar e Compartilhar */}
      <div className="flex items-center gap-5 border-t border-gray-100 pt-3 dark:border-gray-700">
        {/* Botão de Reação Expressiva + Resumo de Reações */}
        <div className="flex items-center gap-2">
          <div
            className="relative"
            onMouseEnter={openReactionMenu}
            onMouseLeave={closeReactionMenuWithDelay}
          >
            {showReactionMenu && (
              <div
                onMouseEnter={openReactionMenu}
                onMouseLeave={closeReactionMenuWithDelay}
                className="absolute bottom-full left-0 z-20 pb-2"
              >
                <div className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800">
                  {POST_REACTIONS.map((item) => (
                    <button
                      key={item.emoji}
                      type="button"
                      title={item.label}
                      onClick={() => handleSelectReaction(item.emoji)}
                      className={`rounded-full p-1 text-base transition hover:scale-125 ${
                        currentReaction === item.emoji
                          ? 'bg-indigo-100 dark:bg-indigo-900/60'
                          : ''
                      }`}
                    >
                      {item.emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleSelectReaction(currentReaction || '❤️')}
              onContextMenu={(e) => {
                e.preventDefault();
                setShowReactionMenu((prev) => !prev);
              }}
              className={`flex items-center gap-1 text-sm transition ${
                currentReaction
                  ? 'font-semibold text-red-500'
                  : 'text-gray-500 hover:text-red-500'
              }`}
            >
              {currentReaction ? (
                <span className="text-base leading-none">{currentReaction}</span>
              ) : (
                <Heart className="h-4 w-4" />
              )}
              {likes.length > 0 && topReactionEmojis.length <= 1 && (
                <span>{likes.length}</span>
              )}
            </button>
          </div>

          {/* Pílula compacta com o resumo quando há mais de 1 tipo de reação */}
          {likes.length > 0 && topReactionEmojis.length > 1 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-700/70 dark:text-gray-200">
              <span className="flex -space-x-1 text-xs leading-none">
                {topReactionEmojis.map((emoji) => (
                  <span key={emoji}>{emoji}</span>
                ))}
              </span>
              <span>{likes.length}</span>
            </span>
          )}
        </div>

        {/* Comentários */}
        <button
          onClick={() => setShowComments(!showComments)}
          className="flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600"
        >
          <MessageSquare className="h-4 w-4" />
          <span>{comments.length}</span>
        </button>

        {/* Enviar para a DM */}

        <Link
  href={`/messages?sharePost=${post.id}`}
  title="Enviar publicação por mensagem direta"
  aria-label="Enviar publicação por mensagem direta"
  className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-400"
>
  <Send className="h-4 w-4" />
  <span className="hidden sm:inline">DM</span>
</Link>

        {/* Repostar (Compartilhar no Feed) */}
        <button
          type="button"
          onClick={toggleRepost}
          title={hasReposted ? 'Desfazer repost' : 'Repostar no feed'}
          className={`flex items-center gap-1 text-sm transition ${
            hasReposted
              ? 'font-semibold text-emerald-600 dark:text-emerald-400'
              : 'text-gray-500 hover:text-emerald-600 dark:hover:text-emerald-400'
          }`}
        >
          <Repeat2 className="h-4 w-4" />
          {reposts.length > 0 && <span>{reposts.length}</span>}
        </button>



        {/* Salvar e Copiar Link */}
        <div className="ml-auto flex items-center gap-4">
          <button
            type="button"
            onClick={toggleSave}
            title={hasSaved ? 'Remover dos salvos' : 'Salvar publicação'}
            className={`flex items-center gap-1 text-xs transition ${
              hasSaved
                ? 'font-semibold text-amber-500'
                : 'text-gray-500 hover:text-amber-500 dark:hover:text-amber-400'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${hasSaved ? 'fill-amber-500' : ''}`} />
            <span>{hasSaved ? 'Salvo' : 'Salvar'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            title="Copiar link da publicação"
            className="flex items-center gap-1 text-xs text-gray-500 transition hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-500" />
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Link copiado!
                </span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" />
                <span>Compartilhar</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Seção de Comentários e Respostas */}
      {showComments && (
        <div className="mt-3 border-t border-gray-100 pt-3 dark:border-gray-700">
          <div className="mb-3 max-h-72 space-y-2.5 overflow-y-auto">
            {rootComments.map((comment) => {
              const replies = getReplies(comment.id);
              return (
                <div key={comment.id} className="space-y-1.5">
                  {renderCommentItem(comment, false)}
                  {replies.map((reply) => renderCommentItem(reply, true, comment.id))}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddComment} className="flex gap-2">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Escreva um comentário..."
              className="flex-1 rounded-md border border-gray-200 px-3 py-1 text-xs focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-md bg-indigo-600 px-3 py-1 text-xs text-white hover:bg-indigo-700"
            >
              Comentar
            </button>
          </form>
        </div>
      )}
    </article>
  );
}