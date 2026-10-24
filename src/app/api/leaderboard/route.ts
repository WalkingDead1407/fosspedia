import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getGlobalLeaderboard, getQuizLeaderboard } from "@/lib/leaderboard";
import { prisma } from "@/lib/prisma";
import { areResultsReleased } from "@/lib/quiz";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "You must be logged in" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const quizId = searchParams.get("quizId");

  if (quizId) {
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId },
      select: { id: true, status: true, startAt: true, endAt: true },
    });
    if (!quiz) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }
    if (!areResultsReleased(quiz) && session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Results are not released yet" },
        { status: 403 }
      );
    }
    return NextResponse.json({ rows: await getQuizLeaderboard(quizId) });
  }

  return NextResponse.json({ rows: await getGlobalLeaderboard() });
}
