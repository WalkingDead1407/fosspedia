import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canTakeQuiz } from "@/lib/quiz";

/**
 * Start (or resume) an attempt for the current user.
 * Only allowed while the quiz window is open and the quiz is published.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "You must be logged in" },
      { status: 401 }
    );
  }

  let body: { quizId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const quizId = typeof body.quizId === "string" ? body.quizId : null;
  if (!quizId) {
    return NextResponse.json({ error: "quizId is required" }, { status: 400 });
  }

  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: { id: true, status: true, startAt: true, endAt: true },
  });
  if (!quiz) {
    return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
  }

  const existing = await prisma.attempt.findUnique({
    where: { quizId_userId: { quizId, userId: session.userId } },
  });

  if (existing?.status === "SUBMITTED") {
    return NextResponse.json(
      { error: "You have already submitted this quiz", submitted: true },
      { status: 409 }
    );
  }

  if (!existing && !canTakeQuiz(quiz)) {
    return NextResponse.json(
      { error: "This quiz is not open right now" },
      { status: 403 }
    );
  }

  const attempt =
    existing ??
    (await prisma.attempt.create({
      data: { quizId, userId: session.userId },
    }));

  const answers = await prisma.answer.findMany({
    where: { attemptId: attempt.id },
    select: { questionId: true, optionId: true },
  });

  return NextResponse.json({
    attemptId: attempt.id,
    startedAt: attempt.startedAt,
    answers,
  });
}
