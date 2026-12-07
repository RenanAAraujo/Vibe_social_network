import Link from 'next/link';
import React from 'react';

export function renderRichText(
  text: string,
  onHashtagClick?: (tag: string) => void
): React.ReactNode {
  if (!text) return null;

  const parts = text.split(/(https?:\/\/[^\s<>"')]+|@[a-zA-Z0-9_]+|#[a-zA-Z0-9_À-ÿ]+)/g);

  return parts.map((part, index) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="break-all text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {part}
        </a>
      );
    }

    if (part.startsWith('@') && part.length > 1) {
      const username = part.slice(1);
      return (
        <Link
          key={index}
          href={`/u/${username}`}
          onClick={(e) => e.stopPropagation()}
          className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {part}
        </Link>
      );
    }

    if (part.startsWith('#') && part.length > 1) {
      return (
        <button
          key={index}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onHashtagClick) {
              onHashtagClick(part);
            }
          }}
          className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {part}
        </button>
      );
    }

    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}