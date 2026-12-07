'use client';

import { useEffect, useRef, useState } from 'react';
import { Play, Pause } from 'lucide-react';

interface AudioMessagePlayerProps {
  src: string;
  initialDuration?: number | null;
  isMine: boolean;
}

function formatSeconds(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function AudioMessagePlayer({
  src,
  initialDuration,
  isMine,
}: AudioMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(initialDuration || 0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [src]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play();
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !duration) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="my-0.5 flex min-w-[210px] max-w-[260px] items-center gap-2.5 py-0.5"
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
          isMine
            ? 'bg-white/20 text-white hover:bg-white/30'
            : 'bg-indigo-600 text-white hover:bg-indigo-500'
        }`}
      >
        {isPlaying ? (
          <Pause className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
        )}
      </button>

      <div className="flex flex-1 flex-col gap-1">
        <div
          onClick={handleSeek}
          className={`h-1.5 w-full cursor-pointer overflow-hidden rounded-full ${
            isMine ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700'
          }`}
        >
          <div
            style={{ width: `${progress}%` }}
            className={`h-full rounded-full transition-all duration-100 ${
              isMine ? 'bg-white' : 'bg-indigo-600 dark:bg-indigo-400'
            }`}
          />
        </div>

        <div
          className={`flex justify-between text-[10px] font-medium ${
            isMine ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <span>{isPlaying ? formatSeconds(currentTime) : formatSeconds(duration)}</span>
          <span>Áudio</span>
        </div>
      </div>
    </div>
  );
}