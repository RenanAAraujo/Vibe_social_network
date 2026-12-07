'use client';

import { useState, useRef, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Image, Send, X, BarChart2, Plus } from 'lucide-react';

export default function CreatePostForm({ onPostCreated }: { onPostCreated: () => void }) {
  const [text, setText] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Estados para Enquete (Poll)
  const [showPoll, setShowPoll] = useState(false);
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  // Estados para autocomplete de menções (@username)
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionResults, setMentionResults] = useState<
    { id: string; username: string; full_name: string | null; avatar_url: string | null }[]
  >([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const supabase = createClient();

  useEffect(() => {
    if (!image) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(image);
    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [image]);

  useEffect(() => {
    if (mentionQuery === null) {
      setMentionResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      let query = supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .limit(5);

      if (mentionQuery.length > 0) {
        query = query.or(
          `username.ilike.%${mentionQuery}%,full_name.ilike.%${mentionQuery}%`
        );
      }

      const { data } = await query;
      setMentionResults(data || []);
    }, 150);

    return () => clearTimeout(timer);
  }, [mentionQuery, supabase]);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setText(value);

    const cursorPos = e.target.selectionStart || 0;
    const textBeforeCursor = value.slice(0, cursorPos);
    const match = textBeforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_.]*)$/);

    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handleSelectMention = (username: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const cursorPos = textarea.selectionStart || text.length;
    const textBeforeCursor = text.slice(0, cursorPos);
    const textAfterCursor = text.slice(cursorPos);

    const replacedBefore = textBeforeCursor.replace(
      /(?:^|\s)@([a-zA-Z0-9_.]*)$/,
      (fullMatch) => (fullMatch.startsWith(' ') ? ` @${username} ` : `@${username} `)
    );

    const nextText = replacedBefore + textAfterCursor;
    setText(nextText);
    setMentionQuery(null);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(replacedBefore.length, replacedBefore.length);
    }, 0);
  };

  const handleRemoveImage = () => {
    setImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // --- CONTROLES DA ENQUETE ---

  const togglePoll = () => {
    if (showPoll) {
      setShowPoll(false);
      setPollOptions(['', '']);
    } else {
      setShowPoll(true);
    }
  };

  const handlePollOptionChange = (index: number, value: string) => {
    setPollOptions((prev) => prev.map((opt, idx) => (idx === index ? value : opt)));
  };

  const addPollOption = () => {
    if (pollOptions.length < 4) {
      setPollOptions((prev) => [...prev, '']);
    }
  };

  const removePollOption = (index: number) => {
    if (pollOptions.length > 2) {
      setPollOptions((prev) => prev.filter((_, idx) => idx !== index));
    }
  };

  const validPollOptions = showPoll
    ? pollOptions.map((o) => o.trim()).filter(Boolean)
    : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !image) return;

    if (showPoll && validPollOptions.length < 2) {
      alert('Preencha pelo menos 2 opções para a enquete.');
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Não autenticado');

      let imageUrl: string | null = null;

      if (image) {
        const fileExt = image.name.split('.').pop();
        const fileName = `${user.id}/${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('posts')
          .upload(fileName, image);

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from('posts')
          .getPublicUrl(fileName);

        imageUrl = publicUrlData.publicUrl;
      }

      const { data: createdPost, error: postError } = await supabase
        .from('posts')
        .insert({
          author_id: user.id,
          content_text: text.trim() || null,
          image_url: imageUrl,
        })
        .select('id')
        .single();

      if (postError) throw postError;

      // Insere as opções da enquete se estiver ativada
      if (showPoll && createdPost && validPollOptions.length >= 2) {
        const optionsPayload = validPollOptions.map((optionText, idx) => ({
          post_id: createdPost.id,
          option_text: optionText,
          position: idx,
        }));

        const { error: pollError } = await supabase
          .from('poll_options')
          .insert(optionsPayload);

        if (pollError) throw pollError;
      }

      setText('');
      setMentionQuery(null);
      setShowPoll(false);
      setPollOptions(['', '']);
      handleRemoveImage();
      onPostCreated();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao criar publicação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-4 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-sm backdrop-blur-md transition dark:border-slate-800/80 dark:bg-slate-900/65"
    >
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={handleTextChange}
          placeholder={
            showPoll
              ? 'Faça uma pergunta para a enquete...'
              : 'No que você está pensando? Use @ para mencionar ou # para hashtags...'
          }
          rows={3}
          className="w-full resize-none rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/60 dark:text-white dark:focus:bg-slate-950"
        />

        {mentionQuery !== null && mentionResults.length > 0 && (
          <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
            {mentionResults.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => handleSelectMention(user.username)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition hover:bg-indigo-50 dark:hover:bg-slate-700"
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.username}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500 text-[11px] font-bold text-white">
                    {user.username[0]?.toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {user.full_name || user.username}
                  </p>
                  <p className="text-[11px] text-slate-500">@{user.username}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Criador de Opções da Enquete */}
      {showPoll && (
        <div className="mt-3 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              Opções da enquete (2 a 4)
            </span>
            <button
              type="button"
              onClick={togglePoll}
              className="text-xs text-slate-500 hover:text-red-500"
            >
              Remover enquete
            </button>
          </div>

          {pollOptions.map((option, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={option}
                onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                maxLength={80}
                placeholder={`Opção ${idx + 1}`}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              {pollOptions.length > 2 && (
                <button
                  type="button"
                  onClick={() => removePollOption(idx)}
                  title="Remover opção"
                  className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-red-500 dark:hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}

          {pollOptions.length < 4 && (
            <button
              type="button"
              onClick={addPollOption}
              className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar opção
            </button>
          )}
        </div>
      )}

      {previewUrl && (
        <div className="relative mt-3 inline-block">
          <img
            src={previewUrl}
            alt="Preview da publicação"
            className="max-h-60 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
          />
          <button
            type="button"
            onClick={handleRemoveImage}
            title="Remover imagem"
            className="absolute right-2 top-2 rounded-full bg-slate-900/75 p-1 text-white hover:bg-red-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-indigo-400">
            <Image className="h-4 w-4 text-indigo-500" />
            <span>Foto</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setImage(e.target.files?.[0] || null)}
            />
          </label>

          <button
            type="button"
            onClick={togglePoll}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
              showPoll
                ? 'bg-indigo-50 font-semibold text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-indigo-400'
            }`}
          >
            <BarChart2 className="h-4 w-4 text-violet-500" />
            <span>Enquete</span>
          </button>
        </div>

        <button
          type="submit"
          disabled={loading || (!text.trim() && !image)}
          className="flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:opacity-95 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {loading ? 'Publicando...' : 'Publicar'}
        </button>
      </div>
    </form>
  );
}