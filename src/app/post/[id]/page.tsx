'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import PostCard from '@/components/PostCard';
import PostSkeleton from '@/components/PostSkeleton';
import { useToast } from '@/context/ToastContext';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

export default function SinglePostPage() {
  const params = useParams();
  const router = useRouter();
  const postId = params.id as string;
  const { showToast } = useToast();

  const [post, setPost] = useState<any | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const supabase = createClient();

  useEffect(() => {
    const loadPost = async () => {
      setLoading(true);
      setNotFound(false);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setCurrentUserId(user.id);
      }

      const { data, error } = await supabase
        .from('posts')
        .select(`
          id,
          author_id,
          content_text,
          image_url,
          created_at,
          profiles!posts_author_id_fkey (full_name, username, avatar_url),
          post_likes (user_id),
          comments (id, body, author_id, parent_id, profiles (username), comment_likes (user_id)),
saved_posts (user_id)
        `)
        .eq('id', postId)
        .single();

      if (error || !data) {
        setNotFound(true);
      } else {
        setPost(data);
      }

      setLoading(false);
    };

    if (postId) {
      loadPost();
    }
  }, [postId]);

  const handlePostDeleted = () => {
    showToast('Publicação excluída com sucesso!', 'success');
    router.push('/');
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-800">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar ao Feed
          </Link>
          <h1 className="text-lg font-bold">Publicação</h1>
        </div>
        <div className="flex items-center gap-3">
  <ThemeToggle />
  <h1 className="text-lg font-bold">Mensagens</h1>
</div>
      </header>

      <main className="mx-auto max-w-2xl p-4">
        {loading ? (
          <PostSkeleton />
        ) : notFound || !post ? (
          <div className="mt-10 rounded-lg bg-white p-6 text-center shadow dark:bg-gray-800">
            <h2 className="mb-2 text-lg font-bold">Publicação não encontrada</h2>
            <p className="mb-4 text-sm text-gray-500">
              Este post pode ter sido excluído ou o link está incorreto.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <ArrowLeft className="h-4 w-4" /> Ir para o Feed
            </Link>
          </div>
        ) : (
          <PostCard
            post={post}
            currentUserId={currentUserId!}
            onPostDeleted={handlePostDeleted}
          />
        )}
      </main>
    </div>
  );
}