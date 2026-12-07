'use client';

import { Sparkles, Flame, Users, Feather, Award } from 'lucide-react';

interface ProfileBadgesProps {
  createdAt?: string | null;
  postsCount: number;
  followersCount: number;
  totalLikesReceived: number;
}

export default function ProfileBadges({
  createdAt,
  postsCount,
  followersCount,
  totalLikesReceived,
}: ProfileBadgesProps) {
  const badges: {
    id: string;
    label: string;
    description: string;
    icon: React.ReactNode;
    style: string;
  }[] = [];

  // 1. Pioneiro (membro cadastrado até o final de 2026)
  if (createdAt && new Date(createdAt).getFullYear() <= 2026) {
    badges.push({
      id: 'pioneer',
      label: 'Pioneiro',
      description: 'Um dos primeiros membros da comunidade Vibe',
      icon: <Sparkles className="h-3.5 w-3.5" />,
      style:
        'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300',
    });
  }

  // 2. Primeira Voz / Criador Ativo
  if (postsCount >= 5) {
    badges.push({
      id: 'active-creator',
      label: 'Criador Ativo',
      description: 'Publicou 5 ou mais conteúdos no Vibe',
      icon: <Flame className="h-3.5 w-3.5" />,
      style:
        'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-700/60 dark:bg-orange-950/40 dark:text-orange-300',
    });
  } else if (postsCount >= 1) {
    badges.push({
      id: 'first-post',
      label: 'Primeira Voz',
      description: 'Já compartilhou ideias no feed',
      icon: <Feather className="h-3.5 w-3.5" />,
      style:
        'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700/60 dark:bg-indigo-950/40 dark:text-indigo-300',
    });
  }

  // 3. Popular (5 ou mais seguidores)
  if (followersCount >= 5) {
    badges.push({
      id: 'popular',
      label: 'Popular',
      description: 'Conquistou 5 ou mais seguidores',
      icon: <Users className="h-3.5 w-3.5" />,
      style:
        'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    });
  }

  // 4. Destaque da Comunidade (10 ou mais reações recebidas nos posts)
  if (totalLikesReceived >= 10) {
    badges.push({
      id: 'community-star',
      label: 'Destaque',
      description: 'Recebeu 10 ou mais reações nas publicações',
      icon: <Award className="h-3.5 w-3.5" />,
      style:
        'border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-700/60 dark:bg-purple-950/40 dark:text-purple-300',
    });
  }

  if (badges.length === 0) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {badges.map((badge) => (
        <span
          key={badge.id}
          title={badge.description}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.style}`}
        >
          {badge.icon}
          <span>{badge.label}</span>
        </span>
      ))}
    </div>
  );
}