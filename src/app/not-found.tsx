import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <p className="text-5xl font-bold text-slate-300 dark:text-slate-600">
        404
      </p>
      <h1 className="text-2xl font-bold tracking-tight">Page not found</h1>
      <p className="text-slate-500 dark:text-slate-400">
        The page you&apos;re looking for doesn&apos;t exist or you don&apos;t
        have access to it.
      </p>
      <div className="flex justify-center gap-2">
        <Link href="/" className="btn-secondary">
          Home
        </Link>
        <Link href="/dashboard" className="btn-primary">
          Dashboard
        </Link>
      </div>
    </div>
  );
}
