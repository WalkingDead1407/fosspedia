import { NextResponse } from "next/server";
import { z } from "zod";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  questionId: z.string().min(1),
  optionId: z.string().min(1).nullable(),
});

/**
 * Autosave a single answer while the participant is taking the quiz.
 * Keeps in-progress work (resume) and powers the admin live monitor.
 * Nothing is graded here — grading happens on submit.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "You must be logged in" },
      { status: 401 }
    );
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid answer payload" },
      { status: 400 }
    );
  }

  const attempt = await prisma.attempt.findUnique({
    where: { id },
    select: { id: true, userId: true, status: true, quizId: true },
  });
  if (!attempt || attempt.userId !== session.userId) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }
  if (attempt.status === "SUBMITTED") {
    return NextResponse.json(
      { error: "Attempt already submitted" },
      { status: 409 }
    );
  }

  // Make sure the question and option belong to this attempt's quiz.
  const question = await prisma.question.findFirst({
    where: { id: parsed.data.questionId, quizId: attempt.quizId },
    select: { id: true, options: { select: { id: true } } },
  });
  if (!question) {
    return NextResponse.json(
      { error: "Question not found in this quiz" },
      { status: 404 }
    );
  }

  const optionId =
    parsed.data.optionId &&
    question.options.some((option) => option.id === parsed.data.optionId)
      ? parsed.data.optionId
      : null;

  if (optionId === null && parsed.data.optionId !== null) {
    return NextResponse.json(
      { error: "Selected option does not belong to the question" },
      { status: 400 }
    );
  }

  await prisma.answer.upsert({
    where: {
      attemptId_questionId: { attemptId: attempt.id, questionId: question.id },
    },
    create: { attemptId: attempt.id, questionId: question.id, optionId },
    update: { optionId, answeredAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
