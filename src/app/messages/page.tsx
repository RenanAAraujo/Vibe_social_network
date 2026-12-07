'use client';

import { useEffect, useState, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/context/ToastContext';
import { useUnreadMessages } from '@/context/UnreadMessagesContext';
import ThemeToggle from '@/components/ThemeToggle';
import AudioMessagePlayer from '@/components/AudioMessagePlayer';
import {
  ArrowLeft,
  Send,
  MessageSquare,
  Search,
  User,
  ImagePlus,
  X,
  CheckCheck,
  Loader2,
  Reply,
  Pencil,
  Trash2,
  Check,
  Mic,
  ExternalLink,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface ChatUser {
  id: string;
  full_name: string | null;
  username: string;
  avatar_url: string | null;
  unreadCount?: number;
  lastMessage?: string;
}

interface SharedPostPreview {
  id: string;
  content_text: string | null;
  image_url: string | null;
  profiles?: {
    full_name: string | null;
    username: string;
  } | null;
}

interface MessageItem {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string | null;
  image_url?: string | null;
  audio_url?: string | null;
  audio_duration?: number | null;
  shared_post_id?: string | null;
  shared_post?: SharedPostPreview | null;
  reaction?: string | null;
  reply_to_id?: string | null;
  is_edited?: boolean;
  is_read: boolean;
  created_at: string;
}

const MESSAGE_SELECT_QUERY = `
  *,
  shared_post:posts!messages_shared_post_id_fkey (
    id,
    content_text,
    image_url,
    profiles!posts_author_id_fkey (full_name, username)
  )
`;

const QUICK_REACTIONS = ['❤️', '😂', '👍', '😮', '🔥'];

function formatMessageTime(dateString: string) {
  return new Date(dateString).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDateDividerLabel(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMsgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfMsgDay.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 0) return 'Hoje';
  if (diffDays === 1) return 'Ontem';

  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function isSameCalendarDay(a: string, b: string) {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function extractFirstUrl(text: string | null): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  return match ? match[0] : null;
}

function formatRecordingTimer(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function MessagesContent() {
  const searchParams = useSearchParams();
  const initialUsername = searchParams.get('user');
  const initialSharedPostId = searchParams.get('sharePost');
  const { showToast } = useToast();
  const { soundEnabled, toggleSound, refreshUnreadCount } = useUnreadMessages();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [sending, setSending] = useState(false);

  // Anexo de imagem
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Post pendente para compartilhar (vindo via ?sharePost=...)
  const [pendingSharedPost, setPendingSharedPost] = useState<SharedPostPreview | null>(null);

  // Gravação de Áudio (MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recordingSecondsRef = useRef(0);
  const cancelRecordingFlagRef = useRef(false);

  // Responder, Editar e Destacar
  const [replyingTo, setReplyingTo] = useState<MessageItem | null>(null);
  const [editingMessage, setEditingMessage] = useState<MessageItem | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Ações rápidas e Lightbox
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Presença e Digitando
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false);
  const typingChannelRef = useRef<any>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [supabase] = useState(() => createClient());

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!lightboxImageUrl) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImageUrl(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxImageUrl]);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, isOtherUserTyping]);

  // Carrega post pendente caso exista ?sharePost=<id> na URL
  useEffect(() => {
    if (!initialSharedPostId) return;

    const loadSharedPost = async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(
          'id, content_text, image_url, profiles!posts_author_id_fkey (full_name, username)'
        )
        .eq('id', initialSharedPostId)
        .single();

      if (error || !data) return;

      const authorProfile = Array.isArray(data.profiles)
        ? data.profiles[0]
        : data.profiles;

      setPendingSharedPost({
        id: data.id,
        content_text: data.content_text,
        image_url: data.image_url,
        profiles: authorProfile || null,
      });
    };

    loadSharedPost();
  }, [initialSharedPostId, supabase]);

  // 1. Carrega contatos e prévia das conversas
  const loadUsersAndConversations = async (userId: string) => {
    const [profilesRes, allMessagesRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url')
        .neq('id', userId)
        .order('full_name', { ascending: true }),
      supabase
        .from('messages')
        .select(
          'id, sender_id, recipient_id, content, image_url, audio_url, shared_post_id, is_read, created_at'
        )
        .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
        .order('created_at', { ascending: false }),
    ]);

    const profiles = profilesRes.data || [];
    const allMsgs = allMessagesRes.data || [];

    const enrichedUsers: ChatUser[] = profiles.map((p) => {
      const conversationMsgs = allMsgs.filter(
        (m) => m.sender_id === p.id || m.recipient_id === p.id
      );
      const unreadCount = conversationMsgs.filter(
        (m) => m.sender_id === p.id && !m.is_read
      ).length;

      const latest = conversationMsgs[0];
      const previewText = latest
        ? latest.content ||
          (latest.audio_url
            ? '🎤 Mensagem de áudio'
            : latest.image_url
            ? '📷 Foto'
            : latest.shared_post_id
            ? '📌 Publicação compartilhada'
            : '')
        : undefined;

      return {
        ...p,
        unreadCount,
        lastMessage: previewText,
      };
    });

    enrichedUsers.sort((a, b) => {
      if ((b.unreadCount || 0) !== (a.unreadCount || 0)) {
        return (b.unreadCount || 0) - (a.unreadCount || 0);
      }
      if (a.lastMessage && !b.lastMessage) return -1;
      if (!a.lastMessage && b.lastMessage) return 1;
      return 0;
    });

    setUsers(enrichedUsers);
    setLoadingUsers(false);

    if (initialUsername) {
      const target = enrichedUsers.find(
        (u) => u.username.toLowerCase() === initialUsername.toLowerCase()
      );
      if (target) {
        setSelectedUser(target);
      }
    }
  };

  useEffect(() => {
    const init = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);
      await loadUsersAndConversations(user.id);
    };
    init();
  }, []);

  // 2. Presença Online
  useEffect(() => {
    if (!currentUserId) return;

    const presenceChannel = supabase.channel('vibe:online-users', {
      config: { presence: { key: currentUserId } },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        setOnlineUserIds(new Set(Object.keys(state)));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({
            user_id: currentUserId,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(presenceChannel);
    };
  }, [currentUserId, supabase]);

  // 3. Carrega histórico da conversa selecionada e marca como lida
  useEffect(() => {
    setReplyingTo(null);
    setEditingMessage(null);
    setNewMessage('');
    clearSelectedImage();
    stopAndDiscardRecording();

    if (!currentUserId || !selectedUser) return;

    const loadConversation = async () => {
      const { data } = await supabase
        .from('messages')
        .select(MESSAGE_SELECT_QUERY)
        .or(
          `and(sender_id.eq.${currentUserId},recipient_id.eq.${selectedUser.id}),and(sender_id.eq.${selectedUser.id},recipient_id.eq.${currentUserId})`
        )
        .order('created_at', { ascending: true });

      setMessages((data as unknown as MessageItem[]) || []);

      await supabase
        .from('messages')
        .update({ is_read: true })
        .eq('sender_id', selectedUser.id)
        .eq('recipient_id', currentUserId)
        .eq('is_read', false);

      setUsers((prev) =>
        prev.map((u) => (u.id === selectedUser.id ? { ...u, unreadCount: 0 } : u))
      );

      await refreshUnreadCount();
    };

    loadConversation();
  }, [currentUserId, selectedUser?.id, supabase, refreshUnreadCount]);

  // 4. Realtime INSERT, UPDATE e DELETE
  useEffect(() => {
    if (!currentUserId) return;

    const channelName = `chat:${currentUserId}:${Date.now()}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload) => {
          const raw = payload.new as MessageItem;
          const isRelevant =
            raw.sender_id === currentUserId || raw.recipient_id === currentUserId;
          if (!isRelevant) return;

          const isCurrentChat =
            selectedUser &&
            ((raw.sender_id === selectedUser.id && raw.recipient_id === currentUserId) ||
              (raw.sender_id === currentUserId && raw.recipient_id === selectedUser.id));

          if (isCurrentChat) {
            let fullMsg: MessageItem = raw;
            if (raw.shared_post_id) {
              const { data: enriched } = await supabase
                .from('messages')
                .select(MESSAGE_SELECT_QUERY)
                .eq('id', raw.id)
                .single();
              if (enriched) fullMsg = enriched as unknown as MessageItem;
            }

            setMessages((prev) => {
              if (prev.some((m) => m.id === fullMsg.id)) return prev;
              return [...prev, fullMsg];
            });

            if (raw.sender_id === selectedUser.id) {
              setIsOtherUserTyping(false);
              await supabase
                .from('messages')
                .update({ is_read: true })
                .eq('id', raw.id);
              await refreshUnreadCount();
            }
          } else if (raw.recipient_id === currentUserId) {
            const preview =
              raw.content ||
              (raw.audio_url
                ? '🎤 Mensagem de áudio'
                : raw.image_url
                ? '📷 Foto'
                : raw.shared_post_id
                ? '📌 Publicação compartilhada'
                : '');
            setUsers((prev) =>
              prev.map((u) =>
                u.id === raw.sender_id
                  ? {
                      ...u,
                      unreadCount: (u.unreadCount || 0) + 1,
                      lastMessage: preview,
                    }
                  : u
              )
            );
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        (payload) => {
          const updated = payload.new as MessageItem;
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (!deletedId) return;

          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
          setReplyingTo((prev) => (prev?.id === deletedId ? null : prev));
          setEditingMessage((prev) => (prev?.id === deletedId ? null : prev));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, selectedUser?.id, supabase, refreshUnreadCount]);

  // 5. Canal "digitando..."
  useEffect(() => {
    setIsOtherUserTyping(false);
    if (!currentUserId || !selectedUser) return;

    const roomId = [currentUserId, selectedUser.id].sort().join(':');
    const typingChannel = supabase.channel(`typing:${roomId}`, {
      config: { broadcast: { self: false } },
    });

    typingChannel
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.userId === selectedUser.id) {
          setIsOtherUserTyping(Boolean(payload.isTyping));
        }
      })
      .subscribe();

    typingChannelRef.current = typingChannel;

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      supabase.removeChannel(typingChannel);
      typingChannelRef.current = null;
    };
  }, [currentUserId, selectedUser?.id, supabase]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setNewMessage(value);

    if (!typingChannelRef.current || !currentUserId) return;

    typingChannelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: currentUserId, isTyping: value.trim().length > 0 },
    });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      typingChannelRef.current?.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: currentUserId, isTyping: false },
      });
    }, 2000);
  };

  // --- GRAVAÇÃO DE ÁUDIO (VOICE NOTES) ---

  const startRecordingAudio = async () => {
    if (!currentUserId || !selectedUser || isRecording || sending) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/ogg';

      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      cancelRecordingFlagRef.current = false;
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);

        const wasCancelled = cancelRecordingFlagRef.current;
        const durationSec = Math.max(1, recordingSecondsRef.current);
        setIsRecording(false);
        setRecordingSeconds(0);

        if (wasCancelled || audioChunksRef.current.length === 0) return;

        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        await uploadAndSendAudio(audioBlob, mimeType, durationSec);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);

      recordingTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        setRecordingSeconds(recordingSecondsRef.current);
      }, 1000);
    } catch (err) {
      console.error('Erro ao acessar microfone:', err);
      showToast('Não foi possível acessar o microfone. Verifique as permissões.', 'error');
    }
  };

  const stopAndSendRecording = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    cancelRecordingFlagRef.current = false;
    mediaRecorderRef.current.stop();
  };

  const stopAndDiscardRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelRecordingFlagRef.current = true;
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const uploadAndSendAudio = async (
    audioBlob: Blob,
    mimeType: string,
    durationSec: number
  ) => {
    if (!currentUserId || !selectedUser) return;

    setSending(true);
    const replyTargetId = replyingTo?.id || null;
    setReplyingTo(null);

    try {
      const ext = mimeType.includes('ogg') ? 'ogg' : 'webm';
      const filePath = `chat/audio/${currentUserId}/${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('posts')
        .upload(filePath, audioBlob, { contentType: mimeType });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('posts')
        .getPublicUrl(filePath);

      const { data, error } = await supabase
        .from('messages')
        .insert({
          sender_id: currentUserId,
          recipient_id: selectedUser.id,
          content: null,
          audio_url: publicUrlData.publicUrl,
          audio_duration: durationSec,
          reply_to_id: replyTargetId,
        })
        .select(MESSAGE_SELECT_QUERY)
        .single();

      if (error) throw error;

      if (data) {
        const msg = data as unknown as MessageItem;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        setUsers((prev) =>
          prev.map((u) =>
            u.id === selectedUser.id ? { ...u, lastMessage: '🎤 Mensagem de áudio' } : u
          )
        );
      }
    } catch (err: any) {
      console.error('Erro ao enviar áudio:', err);
      showToast(err?.message || 'Erro ao enviar mensagem de áudio.', 'error');
    } finally {
      setSending(false);
    }
  };

  // --- ANEXO DE IMAGEM ---

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Selecione apenas arquivos de imagem.', 'error');
      return;
    }

    setEditingMessage(null);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    e.target.value = '';
  };

  const clearSelectedImage = () => {
    setImageFile(null);
    setImagePreview(null);
  };

  // --- REAÇÃO, RESPONDER, EDITAR E APAGAR ---

  const handleToggleReaction = async (message: MessageItem, emoji: string) => {
    const nextReaction = message.reaction === emoji ? null : emoji;
    setActiveActionMsgId(null);

    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, reaction: nextReaction } : m))
    );

    const { error } = await supabase
      .from('messages')
      .update({ reaction: nextReaction })
      .eq('id', message.id);

    if (error) {
      showToast('Não foi possível reagir à mensagem.', 'error');
    }
  };

  const handleStartReply = (message: MessageItem) => {
    setActiveActionMsgId(null);
    setEditingMessage(null);
    setReplyingTo(message);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleStartEdit = (message: MessageItem) => {
    if (!message.content) return;
    setActiveActionMsgId(null);
    setReplyingTo(null);
    clearSelectedImage();
    setEditingMessage(message);
    setNewMessage(message.content);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleCancelEditOrReply = () => {
    if (editingMessage) {
      setEditingMessage(null);
      setNewMessage('');
    }
    setReplyingTo(null);
  };

  const handleDeleteMessage = async (message: MessageItem) => {
    if (!currentUserId || message.sender_id !== currentUserId || deletingMsgId) return;

    setActiveActionMsgId(null);
    setDeletingMsgId(message.id);

    const previousMessages = messages;
    setMessages((prev) => prev.filter((m) => m.id !== message.id));

    if (editingMessage?.id === message.id) {
      setEditingMessage(null);
      setNewMessage('');
    }
    if (replyingTo?.id === message.id) {
      setReplyingTo(null);
    }

    try {
      const { data, error } = await supabase
        .from('messages')
        .delete()
        .eq('id', message.id)
        .eq('sender_id', currentUserId)
        .select('id');

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error('Permissão negada ou mensagem já removida.');
      }

      showToast('Mensagem apagada.', 'success');
    } catch (err: any) {
      console.error('Erro ao apagar mensagem:', err);
      setMessages(previousMessages);
      showToast(err?.message || 'Não foi possível apagar a mensagem.', 'error');
    } finally {
      setDeletingMsgId(null);
    }
  };

  const scrollToReferencedMessage = (targetId: string) => {
    const element = document.getElementById(`msg-${targetId}`);
    if (!element) return;

    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === targetId ? null : prev));
    }, 1600);
  };

  // --- ENVIO OU EDIÇÃO ---

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !selectedUser || sending) return;

    // Caso 1: Salvando edição
    if (editingMessage) {
      const updatedText = newMessage.trim();
      if (!updatedText) return;

      if (updatedText === editingMessage.content) {
        setEditingMessage(null);
        setNewMessage('');
        return;
      }

      const targetId = editingMessage.id;
      setSending(true);
      setEditingMessage(null);
      setNewMessage('');

      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetId ? { ...m, content: updatedText, is_edited: true } : m
        )
      );

      try {
        const { error } = await supabase
          .from('messages')
          .update({ content: updatedText, is_edited: true })
          .eq('id', targetId)
          .eq('sender_id', currentUserId);

        if (error) throw error;
      } catch (err) {
        console.error('Erro ao editar mensagem:', err);
        showToast('Não foi possível salvar a edição.', 'error');
      } finally {
        setSending(false);
      }
      return;
    }

    // Caso 2: Enviando nova mensagem (texto, foto ou post compartilhado)
    if (!newMessage.trim() && !imageFile && !pendingSharedPost) return;

    const textToSend = newMessage.trim() || null;
    const fileToUpload = imageFile;
    const replyTargetId = replyingTo?.id || null;
    const sharedPostIdToSend = pendingSharedPost?.id || null;

    setNewMessage('');
    setReplyingTo(null);
    setPendingSharedPost(null);
    clearSelectedImage();
    setSending(true);

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingChannelRef.current?.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: currentUserId, isTyping: false },
    });

    try {
      let uploadedImageUrl: string | null = null;

      if (fileToUpload) {
        const fileExt = fileToUpload.name.split('.').pop();
        const filePath = `chat/${currentUserId}/${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('posts')
          .upload(filePath, fileToUpload);

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from('posts')
          .getPublicUrl(filePath);

        uploadedImageUrl = publicUrlData.publicUrl;
      }

      const { data, error } = await supabase
        .from('messages')
        .insert({
          sender_id: currentUserId,
          recipient_id: selectedUser.id,
          content: textToSend,
          image_url: uploadedImageUrl,
          reply_to_id: replyTargetId,
          shared_post_id: sharedPostIdToSend,
        })
        .select(MESSAGE_SELECT_QUERY)
        .single();

      if (error) throw error;

      if (data) {
        const msg = data as unknown as MessageItem;
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        setUsers((prev) =>
          prev.map((u) =>
            u.id === selectedUser.id
              ? {
                  ...u,
                  lastMessage:
                    textToSend ||
                    (uploadedImageUrl ? '📷 Foto' : '📌 Publicação compartilhada'),
                }
              : u
          )
        );
      }
    } catch (err: any) {
      console.error('Erro ao enviar mensagem:', err);
      showToast(err.message || 'Erro ao enviar mensagem.', 'error');
      if (textToSend) setNewMessage(textToSend);
    } finally {
      setSending(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchTerm.toLowerCase();
    return (
      u.username.toLowerCase().includes(q) ||
      (u.full_name && u.full_name.toLowerCase().includes(q))
    );
  });

  const isSelectedUserOnline = selectedUser ? onlineUserIds.has(selectedUser.id) : false;

  const getSenderLabel = (senderId: string) => {
    if (senderId === currentUserId) return 'Você';
    return selectedUser?.full_name || `@${selectedUser?.username}`;
  };

  const getMessageSummaryLabel = (msg: MessageItem) => {
    if (msg.content) return msg.content;
    if (msg.audio_url) return '🎤 Mensagem de áudio';
    if (msg.image_url) return '📷 Foto';
    if (msg.shared_post_id) return '📌 Publicação compartilhada';
    return 'Mensagem';
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100 md:h-screen">
      {/* Cabeçalho */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/80 px-4 py-3.5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#090d16]/80">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar ao Feed
          </Link>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleSound}
              title={
                soundEnabled
                  ? 'Silenciar notificações do chat'
                  : 'Ativar som das notificações'
              }
              aria-label={
                soundEnabled
                  ? 'Silenciar notificações do chat'
                  : 'Ativar som das notificações'
              }
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 transition hover:bg-slate-100 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
            </button>
            <ThemeToggle />
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-sm">
                <MessageSquare className="h-4 w-4" />
              </span>
              <h1 className="text-base font-bold tracking-tight">Mensagens</h1>
            </div>
          </div>
        </div>
      </header>

      {/* Container Principal */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 overflow-hidden p-0 sm:p-4">
        <div className="flex w-full overflow-hidden border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/65 sm:rounded-2xl sm:border">
          {/* Coluna Esquerda: Contatos */}
          <aside
            className={`w-full flex-col border-r border-slate-200/80 dark:border-slate-800/80 sm:flex sm:w-80 ${
              selectedUser ? 'hidden' : 'flex'
            }`}
          >
            <div className="border-b border-slate-200/80 p-3 dark:border-slate-800/80">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar pessoas..."
                  className="w-full rounded-xl border border-slate-200/80 bg-slate-50/80 py-2 pl-9 pr-3 text-xs text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/70 dark:text-white dark:focus:bg-slate-950"
                />
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/70">
              {loadingUsers ? (
                <p className="p-4 text-center text-xs text-slate-500">Carregando contatos...</p>
              ) : filteredUsers.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-500">Nenhuma pessoa encontrada.</p>
              ) : (
                filteredUsers.map((person) => {
                  const isSelected = selectedUser?.id === person.id;
                  const isOnline = onlineUserIds.has(person.id);

                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => setSelectedUser(person)}
                      className={`flex w-full items-center gap-3 p-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                        isSelected ? 'bg-indigo-50/80 dark:bg-indigo-500/15' : ''
                      }`}
                    >
                      <div className="relative shrink-0">
                        {person.avatar_url ? (
                          <img
                            src={person.avatar_url}
                            alt={person.username}
                            className="h-10 w-10 rounded-full border border-indigo-500/20 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 text-sm font-bold text-white">
                            {person.username[0]?.toUpperCase() || <User className="h-4 w-4" />}
                          </div>
                        )}
                        {isOnline && (
                          <span
                            title="Online agora"
                            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <p className="truncate text-sm font-semibold">
                            {person.full_name || person.username}
                          </p>
                          {(person.unreadCount || 0) > 0 && (
                            <span className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-1.5 text-[10px] font-bold text-white shadow-xs">
                              {person.unreadCount}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {person.lastMessage || `@${person.username}`}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Coluna Direita: Conversa */}
          <section
            className={`flex-1 flex-col ${
              selectedUser ? 'flex' : 'hidden sm:flex'
            }`}
          >
            {!selectedUser ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-slate-400">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
                  <MessageSquare className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Selecione alguém para conversar
                </p>
                <p className="mt-1 text-xs">
                  Envie mensagens, áudios, fotos ou compartilhe publicações em tempo real.
                </p>
              </div>
            ) : (
              <>
                {/* Topo da Conversa */}
                <div className="flex items-center gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 sm:hidden dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>

                  <Link
                    href={`/u/${selectedUser.username}`}
                    className="flex items-center gap-2.5 hover:opacity-85"
                  >
                    <div className="relative shrink-0">
                      {selectedUser.avatar_url ? (
                        <img
                          src={selectedUser.avatar_url}
                          alt={selectedUser.username}
                          className="h-9 w-9 rounded-full border border-indigo-500/25 object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 text-xs font-bold text-white">
                          {selectedUser.username[0]?.toUpperCase()}
                        </div>
                      )}
                      {isSelectedUserOnline && (
                        <span
                          title="Online agora"
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                        />
                      )}
                    </div>

                    <div>
                      <p className="text-sm font-bold leading-tight">
                        {selectedUser.full_name || selectedUser.username}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isOtherUserTyping ? (
                          <span className="font-medium text-indigo-600 dark:text-indigo-400">
                            digitando...
                          </span>
                        ) : isSelectedUserOnline ? (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            online
                          </span>
                        ) : (
                          `@${selectedUser.username}`
                        )}
                      </p>
                    </div>
                  </Link>
                </div>

                {/* Lista de Mensagens */}
                <div
                  onClick={() => setActiveActionMsgId(null)}
                  className="flex-1 space-y-4 overflow-y-auto bg-slate-50/60 p-4 dark:bg-slate-950/40"
                >
                  {messages.length === 0 && !isOtherUserTyping ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      Nenhuma mensagem ainda. Diga oi para @{selectedUser.username}!
                    </p>
                  ) : (
                    messages.map((msg, index) => {
                      const isMine = msg.sender_id === currentUserId;
                      const showActions = activeActionMsgId === msg.id;
                      const isHighlighted = highlightedMsgId === msg.id;

                      const showDateDivider =
                        index === 0 ||
                        !isSameCalendarDay(messages[index - 1].created_at, msg.created_at);

                      const referencedMsg = msg.reply_to_id
                        ? messages.find((m) => m.id === msg.reply_to_id) || null
                        : null;

                      const detectedUrl = extractFirstUrl(msg.content);
                      let parsedHostname = '';
                      if (detectedUrl) {
                        try {
                          parsedHostname = new URL(detectedUrl).hostname.replace(/^www\./, '');
                        } catch {
                          parsedHostname = detectedUrl;
                        }
                      }

                      return (
                        <div key={msg.id}>
                          {/* Separador Cronológico de Data */}
                          {showDateDivider && (
                            <div className="my-3 flex justify-center">
                              <span className="rounded-full border border-slate-200/80 bg-white/90 px-3 py-0.5 text-[11px] font-medium text-slate-500 shadow-2xs backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-400">
                                {getDateDividerLabel(msg.created_at)}
                              </span>
                            </div>
                          )}

                          <div
                            id={`msg-${msg.id}`}
                            className={`group relative flex flex-col rounded-2xl transition-colors duration-500 ${
                              isMine ? 'items-end' : 'items-start'
                            } ${isHighlighted ? 'bg-indigo-500/15 p-1' : ''}`}
                          >
                            {/* Barra Flutuante de Ações */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`mb-1 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 shadow-md transition-opacity dark:border-slate-700 dark:bg-slate-800 ${
                                showActions
                                  ? 'opacity-100'
                                  : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100'
                              }`}
                            >
                              {QUICK_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleToggleReaction(msg, emoji)}
                                  className={`rounded-full p-1 text-sm transition hover:scale-125 ${
                                    msg.reaction === emoji
                                      ? 'bg-indigo-100 dark:bg-indigo-900/60'
                                      : ''
                                  }`}
                                >
                                  {emoji}
                                </button>
                              ))}

                              <span className="mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-slate-700" />

                              <button
                                type="button"
                                onClick={() => handleStartReply(msg)}
                                title="Responder"
                                aria-label="Responder"
                                className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-indigo-400"
                              >
                                <Reply className="h-3.5 w-3.5" />
                              </button>

                              {isMine && msg.content && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(msg)}
                                  title="Editar mensagem"
                                  aria-label="Editar mensagem"
                                  className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-indigo-400"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}

                              {isMine && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg)}
                                  disabled={deletingMsgId === msg.id}
                                  title="Apagar mensagem"
                                  aria-label="Apagar mensagem"
                                  className="rounded-full p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Balão da Mensagem */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveActionMsgId(showActions ? null : msg.id);
                              }}
                              className={`relative max-w-[78%] cursor-pointer rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
                                isMine
                                  ? 'rounded-br-xs bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-indigo-500/15'
                                  : 'rounded-bl-xs border border-slate-200/80 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-100'
                              }`}
                            >
                              {/* Bloco de Citação (Reply) */}
                              {msg.reply_to_id && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (referencedMsg) {
                                      scrollToReferencedMessage(referencedMsg.id);
                                    }
                                  }}
                                  className={`mb-2 block w-full rounded-xl border-l-2 px-2.5 py-1.5 text-left text-xs transition ${
                                    isMine
                                      ? 'border-white/80 bg-black/15 text-indigo-100 hover:bg-black/25'
                                      : 'border-indigo-500 bg-slate-100/90 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {referencedMsg ? (
                                    <>
                                      <p className="font-semibold">
                                        {getSenderLabel(referencedMsg.sender_id)}
                                      </p>
                                      <p className="truncate opacity-90">
                                        {getMessageSummaryLabel(referencedMsg)}
                                      </p>
                                    </>
                                  ) : (
                                    <p className="italic opacity-75">
                                      Mensagem original apagada
                                    </p>
                                  )}
                                </button>
                              )}

                              {/* Cartão de Publicação Compartilhada na DM */}
                              {msg.shared_post && (
                                <Link
                                  href={`/?post=${msg.shared_post.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className={`mb-2 block overflow-hidden rounded-xl border p-2.5 text-left transition ${
                                    isMine
                                      ? 'border-white/20 bg-black/15 hover:bg-black/25'
                                      : 'border-slate-200/90 bg-slate-50/90 hover:border-indigo-400 dark:border-slate-700/80 dark:bg-slate-800/70'
                                  }`}
                                >
                                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold">
                                    <Share2 className="h-3 w-3 shrink-0" />
                                    <span className="truncate">
                                      Post de{' '}
                                      {msg.shared_post.profiles?.full_name ||
                                        `@${msg.shared_post.profiles?.username || 'usuário'}`}
                                    </span>
                                  </div>
                                  {msg.shared_post.content_text && (
                                    <p className="line-clamp-2 text-xs opacity-90">
                                      {msg.shared_post.content_text}
                                    </p>
                                  )}
                                  {msg.shared_post.image_url && (
                                    <img
                                      src={msg.shared_post.image_url}
                                      alt="Miniatura do post"
                                      className="mt-1.5 h-24 w-full rounded-lg object-cover"
                                    />
                                  )}
                                </Link>
                              )}

                              {/* Player de Áudio (Voice Note) */}
                              {msg.audio_url && (
                                <AudioMessagePlayer
                                  src={msg.audio_url}
                                  initialDuration={msg.audio_duration}
                                  isMine={isMine}
                                />
                              )}

                              {/* Imagem Anexada */}
                              {msg.image_url && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxImageUrl(msg.image_url!);
                                  }}
                                  className="mb-1.5 block overflow-hidden rounded-xl focus:outline-none"
                                >
                                  <img
                                    src={msg.image_url}
                                    alt="Foto enviada"
                                    className="max-h-64 w-full cursor-zoom-in object-cover transition hover:opacity-95"
                                  />
                                </button>
                              )}

                              {/* Texto da Mensagem */}
                              {msg.content && (
                                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                              )}

                              {/* Link Preview Automático */}
                              {detectedUrl && (
                                <a
                                  href={detectedUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className={`mt-2 flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-xs transition ${
                                    isMine
                                      ? 'border-white/20 bg-black/15 text-white hover:bg-black/25'
                                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200'
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <img
                                      src={`https://www.google.com/s2/favicons?domain=${parsedHostname}&sz=32`}
                                      alt=""
                                      className="h-4 w-4 shrink-0 rounded-xs"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold">{parsedHostname}</p>
                                      <p className="truncate text-[11px] opacity-80">
                                        {detectedUrl}
                                      </p>
                                    </div>
                                  </div>
                                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                </a>
                              )}

                              {/* Rodapé do Balão */}
                              <div
                                className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                                  isMine ? 'text-indigo-200' : 'text-slate-400'
                                }`}
                              >
                                {msg.is_edited && (
                                  <span className="italic opacity-85">editada</span>
                                )}
                                <span>{formatMessageTime(msg.created_at)}</span>
                                {isMine && (
                                  <span
                                    title={msg.is_read ? 'Lida' : 'Enviada'}
                                    className="inline-flex items-center"
                                  >
                                    <CheckCheck
                                      className={`h-3.5 w-3.5 transition-colors ${
                                        msg.is_read
                                          ? 'text-sky-300'
                                          : 'text-indigo-200/60'
                                      }`}
                                    />
                                  </span>
                                )}
                              </div>

                              {/* Reação Aplicada */}
                              {msg.reaction && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleReaction(msg, msg.reaction!);
                                  }}
                                  title="Clique para remover reação"
                                  className={`absolute -bottom-3 ${
                                    isMine ? 'left-2' : 'right-2'
                                  } flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-xs shadow-sm transition hover:scale-110 dark:border-slate-700 dark:bg-slate-800`}
                                >
                                  {msg.reaction}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Indicador de "Digitando..." */}
                  {isOtherUserTyping && (
                    <div className="flex justify-start">
                      <div className="flex items-center gap-1 rounded-2xl rounded-bl-xs border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Barra de Contexto: Respondendo ou Editando */}
                {(replyingTo || editingMessage) && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-indigo-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-indigo-950/35">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {editingMessage ? (
                        <Pencil className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <Reply className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      )}
                      <div className="min-w-0 border-l-2 border-indigo-500 pl-2.5">
                        <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {editingMessage
                            ? 'Editando mensagem'
                            : `Respondendo a ${getSenderLabel(replyingTo!.sender_id)}`}
                        </p>
                        <p className="truncate text-slate-600 dark:text-slate-300">
                          {editingMessage
                            ? editingMessage.content
                            : getMessageSummaryLabel(replyingTo!)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelEditOrReply}
                      title="Cancelar"
                      className="rounded-full p-1 text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Preview de Post do Feed Pronto para Compartilhar */}
                {pendingSharedPost && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-indigo-50/60 px-4 py-2 text-xs dark:border-slate-800 dark:bg-indigo-950/30">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Share2 className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <div className="min-w-0">
                        <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Compartilhando post de{' '}
                          {pendingSharedPost.profiles?.full_name ||
                            `@${pendingSharedPost.profiles?.username}`}
                        </p>
                        <p className="truncate text-slate-600 dark:text-slate-300">
                          {pendingSharedPost.content_text || 'Publicação com imagem'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingSharedPost(null)}
                      className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-red-500 dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Preview da Imagem Selecionada */}
                {imagePreview && (
                  <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/90 px-4 py-2 dark:border-slate-800 dark:bg-slate-950/80">
                    <div className="flex items-center gap-3">
                      <img
                        src={imagePreview}
                        alt="Preview"
                        className="h-14 w-14 rounded-xl object-cover shadow-xs"
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Imagem pronta para enviar
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={clearSelectedImage}
                      className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-red-500 dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Barra Inferior: Gravação de Áudio OU Formulário de Envio */}
                {isRecording ? (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-red-50/70 px-4 py-3 dark:border-slate-800/80 dark:bg-red-950/25">
                    <button
                      type="button"
                      onClick={stopAndDiscardRecording}
                      title="Cancelar gravação"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 shadow-xs transition hover:text-red-600 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>

                    <div className="flex items-center gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
                      <span className="h-2.5 w-2.5 animate-ping rounded-full bg-red-500" />
                      <span>Gravando áudio · {formatRecordingTimer(recordingSeconds)}</span>
                    </div>

                    <button
                      type="button"
                      onClick={stopAndSendRecording}
                      title="Enviar áudio"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20 transition hover:opacity-95"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendMessage}
                    className="flex items-center gap-2 border-t border-slate-200/80 bg-white/95 p-3 dark:border-slate-800/80 dark:bg-slate-900/80"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleSelectImage}
                    />

                    {!editingMessage && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Enviar foto"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ImagePlus className="h-5 w-5" />
                      </button>
                    )}

                    <input
                      ref={inputRef}
                      type="text"
                      value={newMessage}
                      onChange={handleInputChange}
                      placeholder={
                        editingMessage
                          ? 'Edite sua mensagem...'
                          : 'Escreva uma mensagem ou cole um link...'
                      }
                      className="flex-1 rounded-full border border-slate-200/80 bg-slate-50/80 px-4 py-2 text-sm text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/70 dark:text-white dark:focus:bg-slate-950"
                    />

                    {!editingMessage &&
                    !newMessage.trim() &&
                    !imageFile &&
                    !pendingSharedPost ? (
                      <button
                        type="button"
                        onClick={startRecordingAudio}
                        disabled={sending}
                        title="Gravar mensagem de áudio"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-indigo-600 hover:text-white disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-indigo-600"
                      >
                        {sending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={
                          editingMessage
                            ? !newMessage.trim() || sending
                            : (!newMessage.trim() && !imageFile && !pendingSharedPost) ||
                              sending
                        }
                        title={editingMessage ? 'Salvar edição' : 'Enviar mensagem'}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20 transition hover:opacity-95 disabled:opacity-50"
                      >
                        {sending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : editingMessage ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {/* Modal Lightbox para Foto Ampliada */}
      {lightboxImageUrl && (
        <div
          onClick={() => setLightboxImageUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            title="Fechar imagem"
            aria-label="Fechar imagem"
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/30"
          >
            <X className="h-6 w-6" />
          </button>

          <img
            src={lightboxImageUrl}
            alt="Visualização ampliada"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <p className="mt-10 text-center text-sm text-slate-500">Carregando chat...</p>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}