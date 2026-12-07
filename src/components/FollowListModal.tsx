'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { X, User } from 'lucide-react';

interface FollowListModalProps {
  userId: string;
  initialTab: 'followers' | 'following';
  isOpen: boolean;
  onClose: () => void;
}

interface UserProfileItem {
  id: string;
  full_name: string | null;
  username: string;
  avatar_url: string | null;
}

export default function FollowListModal({
  userId,
  initialTab,
  isOpen,
  onClose,
}: FollowListModalProps) {
  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab);
  const [users, setUsers] = useState<UserProfileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!isOpen || !userId) return;

    const fetchFollowList = async () => {
      setLoading(true);
      setUsers([]);

      try {
        if (activeTab === 'followers') {
          // Quem segue este usuário (follower_id)
          const { data: followRows, error } = await supabase
            .from('follows')
            .select('follower_id')
            .eq('following_id', userId);

          if (error) throw error;

          const ids = (followRows || []).map((r) => r.follower_id);
          if (ids.length > 0) {
            const { data: profilesData } = await supabase
              .from('profiles')
              .select('id, full_name, username, avatar_url')
              .in('id', ids);

            setUsers(profilesData || []);
          }
        } else {
          // Quem este usuário segue (following_id)
          const { data: followRows, error } = await supabase
            .from('follows')
            .select('following_id')
            .eq('follower_id', userId);

          if (error) throw error;

          const ids = (followRows || []).map((r) => r.following_id);
          if (ids.length > 0) {
            const { data: profilesData } = await supabase
              .from('profiles')
              .select('id, full_name, username, avatar_url')
              .in('id', ids);

            setUsers(profilesData || []);
          }
        }
      } catch (err) {
        console.error('Erro ao carregar lista:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchFollowList();
  }, [isOpen, userId, activeTab]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-lg bg-white shadow-xl dark:bg-gray-800"
      >
        {/* Cabeçalho com Abas */}
        <div className="flex items-center justify-between border-b border-gray-200 px-4 pt-3 dark:border-gray-700">
          <div className="flex gap-6">
            <button
              onClick={() => setActiveTab('followers')}
              className={`border-b-2 pb-3 text-sm font-semibold transition ${
                activeTab === 'followers'
                  ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400'
              }`}
            >
              Seguidores
            </button>
            <button
              onClick={() => setActiveTab('following')}
              className={`border-b-2 pb-3 text-sm font-semibold transition ${
                activeTab === 'following'
                  ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400'
              }`}
            >
              Seguindo
            </button>
          </div>

          <button
            onClick={onClose}
            title="Fechar"
            className="mb-2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Lista de Usuários */}
        <div className="max-h-80 overflow-y-auto p-4">
          {loading ? (
            <p className="py-6 text-center text-sm text-gray-500">Carregando...</p>
          ) : users.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">
              {activeTab === 'followers'
                ? 'Nenhum seguidor ainda.'
                : 'Não segue ninguém ainda.'}
            </p>
          ) : (
            <div className="space-y-3">
              {users.map((item) => (
                <Link
                  key={item.id}
                  href={`/u/${item.username}`}
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-md p-2 transition hover:bg-gray-50 dark:hover:bg-gray-700/60"
                >
                  {item.avatar_url ? (
                    <img
                      src={item.avatar_url}
                      alt={item.full_name || item.username}
                      className="h-10 w-10 rounded-full border border-indigo-500/40 object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500 font-bold text-white">
                      {item.username?.[0]?.toUpperCase() || <User className="h-5 w-5" />}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                      {item.full_name || item.username}
                    </p>
                    <p className="truncate text-xs text-gray-500">@{item.username}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}