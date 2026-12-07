'use client';

import { ExternalLink, PlayCircle, Code2, Globe } from 'lucide-react';

interface LinkPreviewCardProps {
  text: string | null;
}

function extractFirstUrl(text: string | null): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s<>"')]+/i);
  if (!match) return null;
  return match[0].replace(/[.,!?;:]+$/, '');
}

function getYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');

    if (host === 'youtu.be') {
      return parsed.pathname.slice(1).split('/')[0] || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        return parsed.searchParams.get('v');
      }
      if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/')[2] || null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export default function LinkPreviewCard({ text }: LinkPreviewCardProps) {
  const url = extractFirstUrl(text);
  if (!url) return null;

  let hostname = '';
  let pathname = '';
  try {
    const parsed = new URL(url);
    hostname = parsed.hostname.replace(/^www\./, '');
    pathname = parsed.pathname === '/' ? '' : parsed.pathname;
  } catch {
    return null;
  }

  const youtubeId = getYouTubeVideoId(url);
  const isGitHub = hostname === 'github.com';
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`;

  // Cartão especial para vídeos do YouTube
  if (youtubeId) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="group mb-3 block overflow-hidden rounded-lg border border-gray-200 bg-gray-50 transition hover:border-indigo-400 dark:border-gray-700 dark:bg-gray-900/60 dark:hover:border-indigo-500"
      >
        <div className="relative aspect-video max-h-60 w-full overflow-hidden bg-black">
          <img
            src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`}
            alt="Prévia do vídeo no YouTube"
            className="h-full w-full object-cover opacity-90 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/15">
            <PlayCircle className="h-12 w-12 text-white drop-shadow-md transition-transform group-hover:scale-110" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
              YouTube
            </p>
            <p className="truncate text-xs font-medium text-gray-800 dark:text-gray-200">
              {url}
            </p>
          </div>
          <ExternalLink className="h-4 w-4 shrink-0 text-gray-400 group-hover:text-indigo-500" />
        </div>
      </a>
    );
  }

  // Cartão limpo para GitHub ou Links Gerais
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group mb-3 flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50/80 p-3 transition hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-gray-700 dark:bg-gray-900/60 dark:hover:border-indigo-500 dark:hover:bg-gray-800"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
          {isGitHub ? (
            <Code2 className="h-5 w-5 text-gray-800 dark:text-gray-200" />
          ) : (
            <img
              src={faviconUrl}
              alt={hostname}
              className="h-5 w-5 rounded-sm object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 dark:text-white">
            <Globe className="h-3 w-3 shrink-0 text-indigo-500" />
            <span className="truncate">{hostname}</span>
          </div>
          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
            {pathname ? `${hostname}${pathname}` : url}
          </p>
        </div>
      </div>

      <ExternalLink className="h-4 w-4 shrink-0 text-gray-400 transition group-hover:text-indigo-600 dark:group-hover:text-indigo-400" />
    </a>
  );
}