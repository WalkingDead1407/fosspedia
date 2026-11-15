"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  firstZodError,
  optionSchema,
  questionSchema,
  quizDetailsSchema,
} from "@/lib/validation";
import { parseDateTimeLocal } from "@/lib/utils";
import { getQuizPhase } from "@/lib/quiz";

function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function fail(path: string, message: string): never {
  const url = new URL(path, "http://localhost");
  url.searchParams.set("error", message);
  redirect(`${url.pathname}${url.search}`);
}

async function assertQuizNotLive(quizId: string, path: string) {
  const existingQuiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: { status: true, startAt: true, endAt: true },
  });

  if (!existingQuiz) {
    fail(path, "Quiz not found");
  }

  if (getQuizPhase(existingQuiz) === "LIVE") {
    fail(path, "Cannot modify a quiz while it is currently live");
  }

  return existingQuiz;
}

export async function createQuiz(formData: FormData) {
  const session = await requireAdmin();

  const parsed = quizDetailsSchema.safeParse({
    title: str(formData, "title"),
    description: str(formData, "description"),
    startAt: str(formData, "startAt"),
    endAt: str(formData, "endAt"),
  });

  if (!parsed.success) fail("/admin/quizzes/new", firstZodError(parsed.error));

  const quiz = await prisma.quiz.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description || null,
      startAt: parseDateTimeLocal(parsed.data.startAt),
      endAt: parseDateTimeLocal(parsed.data.endAt),
      authorId: session.userId,
    },
  });

  revalidatePath("/admin");
  redirect(`/admin/quizzes/${quiz.id}`);
}

export async function updateQuiz(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const path = `/admin/quizzes/${quizId}`;

  const parsed = quizDetailsSchema.safeParse({
    title: str(formData, "title"),
    description: str(formData, "description"),
    startAt: str(formData, "startAt"),
    endAt: str(formData, "endAt"),
  });
  if (!parsed.success) fail(path, firstZodError(parsed.error));

  await assertQuizNotLive(quizId, path);

  await prisma.quiz.update({
    where: { id: quizId },
    data: {
      title: parsed.data.title,
      description: parsed.data.description || null,
      startAt: parseDateTimeLocal(parsed.data.startAt),
      endAt: parseDateTimeLocal(parsed.data.endAt),
    },
  });

  revalidatePath(path);
  revalidatePath("/admin");
  redirect(path);
}

const VALID_STATUSES = new Set(["DRAFT", "PUBLISHED", "ARCHIVED"]);

export async function setQuizStatus(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const status = str(formData, "status");
  const path = `/admin/quizzes/${quizId}`;

  if (!VALID_STATUSES.has(status)) fail(path, "Invalid status");

  if (status === "PUBLISHED") {
    const problem = await validateForPublish(quizId);
    if (problem) fail(path, problem);
  }

  await assertQuizNotLive(quizId, path);

  await prisma.quiz.update({
    where: { id: quizId },
    data: { status: status as "DRAFT" | "PUBLISHED" | "ARCHIVED" },
  });

  revalidatePath(path);
  revalidatePath("/admin");
  redirect(path);
}

async function validateForPublish(quizId: string): Promise<string | null> {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: {
      questions: {
        select: {
          text: true,
          options: { select: { isCorrect: true } },
        },
      },
    },
  });
  if (!quiz) return "Quiz not found";
  if (quiz.questions.length === 0)
    return "Add at least one question before publishing";

  for (let i = 0; i < quiz.questions.length; i += 1) {
    const question = quiz.questions[i];
    const correct = question.options.filter(
      (option) => option.isCorrect
    ).length;
    if (question.options.length < 2) {
      return `Question ${i + 1} needs at least two options`;
    }
    if (correct !== 1) {
      return `Question ${i + 1} must have exactly one correct answer`;
    }
  }
  return null;
}

export async function deleteQuiz(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const path = `/admin/quizzes/${quizId}`;
  await assertQuizNotLive(quizId, path);
  await prisma.quiz.delete({ where: { id: quizId } });
  revalidatePath("/admin");
  redirect("/admin");
}

export async function addQuestion(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const path = `/admin/quizzes/${quizId}`;

  const parsed = questionSchema.safeParse({
    text: str(formData, "text"),
    explanation: str(formData, "explanation"),
    points: str(formData, "points") || "1",
  });
  if (!parsed.success) fail(path, firstZodError(parsed.error));

  await assertQuizNotLive(quizId, path);

  const last = await prisma.question.findFirst({
    where: { quizId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const question = await prisma.question.create({
    data: {
      quizId,
      text: parsed.data.text,
      explanation: parsed.data.explanation || null,
      points: parsed.data.points,
      order: (last?.order ?? -1) + 1,
    },
  });

  revalidatePath(path);
  redirect(`/admin/quizzes/${quizId}/questions/${question.id}`);
}

export async function updateQuestion(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const path = `/admin/quizzes/${quizId}/questions/${questionId}`;

  const parsed = questionSchema.safeParse({
    text: str(formData, "text"),
    explanation: str(formData, "explanation"),
    points: str(formData, "points") || "1",
  });
  if (!parsed.success) fail(path, firstZodError(parsed.error));

  await assertQuizNotLive(quizId, path);

  await prisma.question.update({
    where: { id: questionId },
    data: {
      text: parsed.data.text,
      explanation: parsed.data.explanation || null,
      points: parsed.data.points,
    },
  });

  revalidatePath(path);
  redirect(path);
}

export async function deleteQuestion(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const path = `/admin/quizzes/${quizId}`;
  await assertQuizNotLive(quizId, path);
  await prisma.question.delete({ where: { id: questionId } });
  revalidatePath(`/admin/quizzes/${quizId}`);
  redirect(`/admin/quizzes/${quizId}`);
}

export async function addOption(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const path = `/admin/quizzes/${quizId}/questions/${questionId}`;

  const parsed = optionSchema.safeParse({ text: str(formData, "text") });
  if (!parsed.success) fail(path, firstZodError(parsed.error));

  const last = await prisma.option.findFirst({
    where: { questionId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  await assertQuizNotLive(quizId, path);

  await prisma.option.create({
    data: {
      questionId,
      text: parsed.data.text,
      order: (last?.order ?? -1) + 1,
    },
  });

  revalidatePath(path);
  redirect(path);
}

export async function updateOption(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const optionId = str(formData, "optionId");
  const path = `/admin/quizzes/${quizId}/questions/${questionId}`;

  const parsed = optionSchema.safeParse({ text: str(formData, "text") });
  if (!parsed.success) fail(path, firstZodError(parsed.error));

  await assertQuizNotLive(quizId, path);

  await prisma.option.update({
    where: { id: optionId },
    data: { text: parsed.data.text },
  });
  revalidatePath(path);
  redirect(path);
}

export async function setCorrectOption(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const optionId = str(formData, "optionId");
  const path = `/admin/quizzes/${quizId}/questions/${questionId}`;

  await assertQuizNotLive(quizId, path);

  await prisma.$transaction([
    prisma.option.updateMany({
      where: { questionId },
      data: { isCorrect: false },
    }),
    prisma.option.update({
      where: { id: optionId },
      data: { isCorrect: true },
    }),
  ]);

  revalidatePath(path);
  redirect(path);
}

/** Swap a question with its neighbour up or down in the display order. */
export async function moveQuestion(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const direction = str(formData, "direction");
  const path = `/admin/quizzes/${quizId}`;

  if (direction !== "up" && direction !== "down")
    fail(path, "Invalid direction");

  await assertQuizNotLive(quizId, path);

  const question = await prisma.question.findFirst({
    where: { id: questionId, quizId },
    select: { id: true, order: true },
  });
  if (!question) fail(path, "Question not found");

  const neighbour = await prisma.question.findFirst({
    where: {
      quizId,
      order:
        direction === "up" ? { lt: question.order } : { gt: question.order },
    },
    orderBy: { order: direction === "up" ? "desc" : "asc" },
    select: { id: true, order: true },
  });
  if (!neighbour) {
    // Already at the top/bottom — nothing to do.
    revalidatePath(path);
    redirect(path);
  }

  await prisma.$transaction([
    prisma.question.update({
      where: { id: question.id },
      data: { order: neighbour.order },
    }),
    prisma.question.update({
      where: { id: neighbour.id },
      data: { order: question.order },
    }),
  ]);

  revalidatePath(path);
  redirect(path);
}

/** Swap an option with its neighbour up or down in the display order. */
export async function moveOption(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const optionId = str(formData, "optionId");
  const direction = str(formData, "direction");
  const path = `/admin/quizzes/${quizId}/questions/${questionId}`;

  if (direction !== "up" && direction !== "down")
    fail(path, "Invalid direction");

  await assertQuizNotLive(quizId, path);

  const option = await prisma.option.findFirst({
    where: { id: optionId, questionId },
    select: { id: true, order: true },
  });
  if (!option) fail(path, "Option not found");

  const neighbour = await prisma.option.findFirst({
    where: {
      questionId,
      order: direction === "up" ? { lt: option.order } : { gt: option.order },
    },
    orderBy: { order: direction === "up" ? "desc" : "asc" },
    select: { id: true, order: true },
  });
  if (!neighbour) {
    revalidatePath(path);
    redirect(path);
  }

  await prisma.$transaction([
    prisma.option.update({
      where: { id: option.id },
      data: { order: neighbour.order },
    }),
    prisma.option.update({
      where: { id: neighbour.id },
      data: { order: option.order },
    }),
  ]);

  revalidatePath(path);
  redirect(path);
}

export async function deleteOption(formData: FormData) {
  await requireAdmin();
  const quizId = str(formData, "quizId");
  const questionId = str(formData, "questionId");
  const optionId = str(formData, "optionId");
  const path = `/admin/quizzes/${quizId}/questions/${questionId}`;
  await assertQuizNotLive(quizId, path);
  await prisma.option.delete({ where: { id: optionId } });
  revalidatePath(path);
  redirect(path);
}
