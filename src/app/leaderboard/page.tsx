import { LiveLeaderboard } from "@/components/LiveLeaderboard";
import { requireUser } from "@/lib/auth";
import { getGlobalLeaderboard } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const session = await requireUser();
  const rows = await getGlobalLeaderboard();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Global leaderboard
        </h1>
        <p className="mt-1 text-slate-500 dark:text-slate-400">
          Points earned across every quiz whose window has closed. Updates
          automatically.
        </p>
      </div>
      <LiveLeaderboard initialRows={rows} currentUserId={session.userId} />
    </div>
  );
}
