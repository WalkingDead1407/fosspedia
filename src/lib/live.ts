import { prisma } from "@/lib/prisma";
import { getQuizPhase, type QuizPhase } from "@/lib/quiz";

export type LiveSnapshot = {
  quiz: {
    id: string;
    title: string;
    phase: QuizPhase;
    startAt: string;
    endAt: string;
    questionCount: number;
  };
  participants: number;
  submitted: number;
  inProgress: number;
  activeRecently: number;
  topScores: {
    userId: string;
    name: string;
    score: number;
    maxScore: number;
    submittedAt: string | null;
  }[];
  recentSubmissions: { score: number; submittedAt: string | null }[];
  generatedAt: string;
};

export async function getLiveSnapshot(
  quizId: string
): Promise<LiveSnapshot | null> {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: {
      id: true,
      title: true,
      status: true,
      startAt: true,
      endAt: true,
      _count: { select: { questions: true, attempts: true } },
    },
  });
  if (!quiz) return null;

  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

  const [submittedCount, activeRecently, submits, topAttempts] =
    await Promise.all([
      prisma.attempt.count({ where: { quizId, status: "SUBMITTED" } }),
      prisma.answer.findMany({
        where: { attempt: { quizId }, answeredAt: { gte: fiveMinutesAgo } },
        select: { attemptId: true },
        distinct: ["attemptId"],
      }),
      prisma.attempt.findMany({
        where: { quizId, status: "SUBMITTED" },
        orderBy: { submittedAt: "desc" },
        take: 15,
        select: { score: true, submittedAt: true },
      }),
      prisma.attempt.findMany({
        where: { quizId, status: "SUBMITTED" },
        orderBy: [{ score: "desc" }, { submittedAt: "asc" }],
        take: 15,
        select: {
          score: true,
          maxScore: true,
          submittedAt: true,
          user: { select: { id: true, name: true } },
        },
      }),
    ]);

  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      phase: getQuizPhase(quiz),
      startAt: quiz.startAt.toISOString(),
      endAt: quiz.endAt.toISOString(),
      questionCount: quiz._count.questions,
    },
    participants: quiz._count.attempts,
    submitted: submittedCount,
    inProgress: quiz._count.attempts - submittedCount,
    activeRecently: activeRecently.length,
    topScores: topAttempts.map((attempt) => ({
      userId: attempt.user.id,
      name: attempt.user.name,
      score: attempt.score,
      maxScore: attempt.maxScore,
      submittedAt: attempt.submittedAt
        ? attempt.submittedAt.toISOString()
        : null,
    })),
    recentSubmissions: submits.map((attempt) => ({
      score: attempt.score,
      submittedAt: attempt.submittedAt
        ? attempt.submittedAt.toISOString()
        : null,
    })),
    generatedAt: new Date().toISOString(),
  };
}
