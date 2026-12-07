'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { UserPlus, UserCheck, Users } from 'lucide-react';

interface SuggestedProfile {
  id: string;
  full_name: string | null;
  username: string;
  avatar_url: string | null;
  bio: string | null;
}

interface SuggestedUsersProps {
  currentUserId: string;
  followingIds: string[];
  onFollowChange: (targetUserId: string, isNowFollowing: boolean) => void;
}

export default function SuggestedUsers({
  currentUserId,
  followingIds,
  onFollowChange,
}: SuggestedUsersProps) {
  const [suggestions, setSuggestions] = useState<SuggestedProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    const fetchSuggestions = async () => {
      if (!currentUserId) return;
      setLoading(true);

      // Busca perfis diferentes do usuário logado
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url, bio')
        .neq('id', currentUserId)
        .limit(20);

      if (!error && data) {
        // Filtra quem o usuário ainda não segue e pega até 5 perfis
        const notFollowedYet = data
          .filter((profile) => !followingIds.includes(profile.id))
          .slice(0, 5);

        setSuggestions(notFollowedYet);
      }
      setLoading(false);
    };

    fetchSuggestions();
  }, [currentUserId]);

  const handleFollowToggle = async (targetUserId: string) => {
    if (processingId) return;
    setProcessingId(targetUserId);

    const currentlyFollowing = followingIds.includes(targetUserId);

    try {
      if (currentlyFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId)
          .eq('following_id', targetUserId);

        if (error) throw error;
        onFollowChange(targetUserId, false);
      } else {
        const { error } = await supabase
          .from('follows')
          .insert({ follower_id: currentUserId, following_id: targetUserId });

        if (error) throw error;
        onFollowChange(targetUserId, true);
      }
    } catch (err) {
      console.error('Erro ao seguir usuário:', err);
      alert('Não foi possível concluir a ação.');
    } finally {
      setProcessingId(null);
    }
  };

  if (loading || suggestions.length === 0) return null;

  return (
    <div className="mb-6 rounded-lg bg-white p-4 shadow dark:bg-gray-800">
      <div className="mb-3 flex items-center gap-2">
        <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
        <h2 className="text-sm font-bold text-gray-800 dark:text-gray-200">
  Sugestões para você
</h2>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1">
        {suggestions.map((dev) => {
          const isFollowing = followingIds.includes(dev.id);
          const isProcessing = processingId === dev.id;

          return (
            <div
              key={dev.id}
              className="flex min-w-[155px] max-w-[175px] shrink-0 flex-col items-center justify-between rounded-lg border border-gray-100 bg-gray-50/70 p-3 text-center transition hover:border-indigo-200 dark:border-gray-700 dark:bg-gray-900/50 dark:hover:border-indigo-500/40"
            >
              <Link href={`/u/${dev.username}`} className="flex flex-col items-center">
                {dev.avatar_url ? (
                  <img
                    src={dev.avatar_url}
                    alt={dev.full_name || dev.username}
                    className="mb-2 h-12 w-12 rounded-full border border-indigo-500/40 object-cover"
                  />
                ) : (
                  <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500 text-base font-bold text-white">
                    {dev.username?.[0]?.toUpperCase()}
                  </div>
                )}

                <p className="line-clamp-1 text-xs font-semibold text-gray-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400">
                  {dev.full_name || dev.username}
                </p>
                <p className="line-clamp-1 text-[11px] text-gray-500">@{dev.username}</p>
              </Link>

              <p className="my-2 line-clamp-1 h-4 text-[11px] text-gray-400">
                {dev.bio || 'Dev na DevSocial'}
              </p>

              <button
                type="button"
                onClick={() => handleFollowToggle(dev.id)}
                disabled={isProcessing}
                className={`flex w-full items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  isFollowing
                    ? 'border border-gray-300 bg-white text-gray-700 hover:border-red-300 hover:text-red-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    Seguindo
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    Seguir
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}