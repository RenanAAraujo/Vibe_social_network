export default function PostSkeleton() {
  return (
    <div className="mb-4 animate-pulse rounded-lg bg-white p-4 shadow dark:bg-gray-800">
      {/* Cabeçalho (Avatar + Nome + @username) */}
      <div className="mb-4 flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-gray-200 dark:bg-gray-700" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-32 rounded bg-gray-200 dark:bg-gray-700" />
          <div className="h-2.5 w-24 rounded bg-gray-200 dark:bg-gray-700" />
        </div>
      </div>

      {/* Linhas de Texto do Post */}
      <div className="mb-4 space-y-2">
        <div className="h-3 w-full rounded bg-gray-200 dark:bg-gray-700" />
        <div className="h-3 w-5/6 rounded bg-gray-200 dark:bg-gray-700" />
        <div className="h-3 w-2/3 rounded bg-gray-200 dark:bg-gray-700" />
      </div>

      {/* Barra Inferior (Curtir, Comentar, Compartilhar) */}
      <div className="flex items-center justify-between border-t border-gray-100 pt-3 dark:border-gray-700">
        <div className="flex gap-6">
          <div className="h-4 w-10 rounded bg-gray-200 dark:bg-gray-700" />
          <div className="h-4 w-10 rounded bg-gray-200 dark:bg-gray-700" />
        </div>
        <div className="h-4 w-20 rounded bg-gray-200 dark:bg-gray-700" />
      </div>
    </div>
  );
}