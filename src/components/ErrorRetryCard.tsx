'use client';

import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorRetryCardProps {
  title?: string;
  message?: string;
  onRetry: () => void;
  retrying?: boolean;
}

export default function ErrorRetryCard({
  title = 'Não foi possível carregar os dados',
  message = 'Verifique sua conexão com a internet e tente novamente.',
  onRetry,
  retrying = false,
}: ErrorRetryCardProps) {
  return (
    <div className="my-4 flex flex-col items-center justify-center rounded-2xl border border-red-200/80 bg-white/95 p-8 text-center shadow-sm backdrop-blur-md dark:border-red-900/40 dark:bg-slate-900/65">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-500 dark:bg-red-950/50 dark:text-red-400">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:opacity-95 disabled:opacity-60"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
        <span>{retrying ? 'Tentando...' : 'Tentar novamente'}</span>
      </button>
    </div>
  );
}