import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getQuizPhase } from "@/lib/quiz";
import { questionImportSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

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
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "Admins only" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const parsed = questionImportSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.join(".");
    return NextResponse.json(
      { error: `${field ? `${field}: ` : ""}${issue.message}` },
      { status: 400 }
    );
  }

  const { id: quizId } = await params;

  const result = await prisma.$transaction(async (tx) => {
    const quiz = await tx.quiz.findUnique({
      where: { id: quizId },
      select: {
        status: true,
        startAt: true,
        endAt: true,
        _count: { select: { attempts: true } },
      },
    });

    if (!quiz) {
      return { error: "Quiz not found", status: 404 };
    }

    if (getQuizPhase(quiz) === "LIVE") {
      return {
        error: "Questions cannot be imported while the quiz is live",
        status: 409,
      };
    }

    if (quiz._count.attempts > 0) {
      return {
        error: "Questions cannot be imported after participants have started",
        status: 409,
      };
    }

    const lastQuestion = await tx.question.aggregate({
      where: { quizId },
      _max: { order: true },
    });

    const firstOrder = (lastQuestion._max.order ?? -1) + 1;

    for (const [index, question] of parsed.data.questions.entries()) {
      await tx.question.create({
        data: {
          quizId,
          text: question.text,
          explanation: question.explanation || null,
          points: question.points,
          order: firstOrder + index,
          options: {
            create: question.options.map((option, optionIndex) => ({
              text: option.text,
              isCorrect: option.isCorrect,
              order: optionIndex,
            })),
          },
        },
      });
    }

    return { imported: parsed.data.questions.length };
  });

  if ("error" in result) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status }
    );
  }

  return NextResponse.json(result, { status: 201 });
}
