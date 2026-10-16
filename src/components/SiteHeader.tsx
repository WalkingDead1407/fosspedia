import Link from "next/link";

import { getSession } from "@/lib/auth";
import { initialsOf } from "@/lib/utils";

const NavLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link
    href={href}
    className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
  >
    {children}
  </Link>
);

export async function SiteHeader() {
  const session = await getSession();

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            FQ
          </span>
          <span className="text-base font-semibold tracking-tight">FossPedia Quiz</span>
        </Link>

        <nav className="hidden items-center gap-1 sm:flex">
          <NavLink href="/dashboard">Dashboard</NavLink>
          <NavLink href="/leaderboard">Leaderboard</NavLink>
          {session?.role === "ADMIN" && <NavLink href="/admin">Admin</NavLink>}
        </nav>

        <div className="flex items-center gap-3">
          {session ? (
            <>
              <div className="hidden items-center gap-2 sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
                  {initialsOf(session.name)}
                </span>
                <span className="text-sm text-slate-600">{session.name}</span>
              </div>
              <form action="/api/auth/logout" method="post">
                <button type="submit" className="btn-secondary px-3 py-1.5">
                  Log out
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-secondary px-3 py-1.5">
                Log in
              </Link>
              <Link href="/register" className="btn-primary px-3 py-1.5">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>

      <nav className="flex items-center gap-1 border-t border-slate-100 px-4 py-2 sm:hidden">
        <NavLink href="/dashboard">Dashboard</NavLink>
        <NavLink href="/leaderboard">Leaderboard</NavLink>
        {session?.role === "ADMIN" && <NavLink href="/admin">Admin</NavLink>}
      </nav>
    </header>
  );
}
