import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { firstZodError, submitAttemptSchema } from "@/lib/validation";

/** Small grace period so a submission sent right at the closing bell is not lost. */
const SUBMIT_GRACE_MS = 5 * 60 * 1000;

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

  const parsed = submitAttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: firstZodError(parsed.error) },
      { status: 400 }
    );
  }

  const attempt = await prisma.attempt.findUnique({
    where: { id },
    include: {
      quiz: {
        select: {
          endAt: true,
          questions: {
            select: {
              id: true,
              points: true,
              options: { select: { id: true, isCorrect: true } },
            },
          },
        },
      },
    },
  });

  if (!attempt || attempt.userId !== session.userId) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  if (attempt.status === "SUBMITTED") {
    return NextResponse.json(
      { error: "This attempt was already submitted" },
      { status: 409 }
    );
  }

  if (Date.now() > new Date(attempt.quiz.endAt).getTime() + SUBMIT_GRACE_MS) {
    return NextResponse.json(
      { error: "The quiz window has closed" },
      { status: 403 }
    );
  }

  const questions = attempt.quiz.questions;
  const maxScore = questions.reduce(
    (total, question) => total + question.points,
    0
  );

  const selectedByQuestion = new Map<string, string>();
  for (const answer of parsed.data.answers) {
    if (answer.optionId)
      selectedByQuestion.set(answer.questionId, answer.optionId);
  }

  const graded = questions.map((question) => {
    const selectedOptionId = selectedByQuestion.get(question.id) ?? null;
    const selectedOption = selectedOptionId
      ? question.options.find((option) => option.id === selectedOptionId)
      : undefined;
    const isCorrect = Boolean(selectedOption?.isCorrect);
    return {
      questionId: question.id,
      optionId: selectedOption?.id ?? null,
      isCorrect,
      pointsAwarded: isCorrect ? question.points : 0,
    };
  });

  const score = graded.reduce(
    (total, answer) => total + answer.pointsAwarded,
    0
  );

  await prisma.$transaction([
    ...graded.map((answer) =>
      prisma.answer.upsert({
        where: {
          attemptId_questionId: {
            attemptId: attempt.id,
            questionId: answer.questionId,
          },
        },
        create: {
          attemptId: attempt.id,
          questionId: answer.questionId,
          optionId: answer.optionId,
          isCorrect: answer.isCorrect,
          pointsAwarded: answer.pointsAwarded,
        },
        update: {
          optionId: answer.optionId,
          isCorrect: answer.isCorrect,
          pointsAwarded: answer.pointsAwarded,
          answeredAt: new Date(),
        },
      })
    ),
    prisma.attempt.update({
      where: { id: attempt.id },
      data: { status: "SUBMITTED", score, maxScore, submittedAt: new Date() },
    }),
  ]);

  // Score and correct answers stay hidden until the quiz window closes.
  return NextResponse.json({ status: "SUBMITTED" });
}
