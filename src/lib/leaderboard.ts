import { prisma } from "@/lib/prisma";

export type LeaderboardRow = {
  rank: number;
  userId: string;
  name: string;
  score: number;
  maxScore: number;
  quizzesTaken: number;
};

export type QuizLeaderboardRow = {
  rank: number;
  userId: string;
  name: string;
  score: number;
  maxScore: number;
  submittedAt: Date | null;
};

/**
 * Global leaderboard across every quiz whose window has already closed.
 * Only released (ended) quizzes count, so live scores stay hidden.
 */
export async function getGlobalLeaderboard(
  limit = 100
): Promise<LeaderboardRow[]> {
  const now = new Date();

  const grouped = await prisma.attempt.groupBy({
    by: ["userId"],
    where: {
      status: "SUBMITTED",
      quiz: { endAt: { lt: now }, status: { in: ["PUBLISHED", "ARCHIVED"] } },
    },
    _sum: { score: true, maxScore: true },
    _count: { _all: true },
    orderBy: [{ _sum: { score: "desc" } }, { _count: { userId: "desc" } }],
    take: limit,
  });

  if (grouped.length === 0) return [];

  const users = await prisma.user.findMany({
    where: { id: { in: grouped.map((row) => row.userId) } },
    select: { id: true, name: true },
  });
  const nameById = new Map(users.map((user) => [user.id, user.name]));

  return grouped.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    name: nameById.get(row.userId) ?? "Unknown",
    score: row._sum.score ?? 0,
    maxScore: row._sum.maxScore ?? 0,
    quizzesTaken: row._count._all,
  }));
}

/** Leaderboard for a single quiz (only meaningful once results are released). */
export async function getQuizLeaderboard(
  quizId: string,
  limit = 100
): Promise<QuizLeaderboardRow[]> {
  const attempts = await prisma.attempt.findMany({
    where: { quizId, status: "SUBMITTED" },
    orderBy: [{ score: "desc" }, { submittedAt: "asc" }],
    take: limit,
    select: {
      userId: true,
      score: true,
      maxScore: true,
      submittedAt: true,
      user: { select: { name: true } },
    },
  });

  return attempts.map((attempt, index) => ({
    rank: index + 1,
    userId: attempt.userId,
    name: attempt.user.name,
    score: attempt.score,
    maxScore: attempt.maxScore,
    submittedAt: attempt.submittedAt,
  }));
}

/** Rank of a single user on the global leaderboard (1-based), or null if unranked. */
export async function getGlobalRank(userId: string): Promise<number | null> {
  const board = await getGlobalLeaderboard(1000);
  const row = board.find((entry) => entry.userId === userId);
  return row?.rank ?? null;
}
