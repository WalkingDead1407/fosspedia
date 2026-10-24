"use client";

import useSWR from "swr";

import {
  LeaderboardTable,
  type LeaderboardRowView,
} from "@/components/LeaderboardTable";

const fetcher = (url: string) => fetch(url).then((response) => response.json());

export function LiveLeaderboard({
  initialRows,
  currentUserId,
}: {
  initialRows: LeaderboardRowView[];
  currentUserId?: string;
}) {
  const { data, isValidating } = useSWR<{ rows: LeaderboardRowView[] }>(
    "/api/leaderboard",
    fetcher,
    {
      fallbackData: { rows: initialRows },
      refreshInterval: 10000,
      revalidateOnFocus: true,
    }
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end gap-2 text-xs text-slate-400">
        <span
          className={`inline-block h-2 w-2 rounded-full ${
            isValidating ? "animate-pulse bg-amber-400" : "bg-emerald-500"
          }`}
        />
        {isValidating ? "Refreshing…" : "Live · updates every 10s"}
      </div>
      <LeaderboardTable
        rows={data?.rows ?? initialRows}
        currentUserId={currentUserId}
      />
    </div>
  );
}
