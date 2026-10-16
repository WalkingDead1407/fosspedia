import Link from "next/link";
import { notFound } from "next/navigation";

import {
  addOption,
  deleteOption,
  deleteQuestion,
  setCorrectOption,
  updateOption,
  updateQuestion,
} from "@/app/admin/actions";
import { ErrorBanner } from "@/components/Banner";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function EditQuestionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; questionId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAdmin();
  const { id: quizId, questionId } = await params;
  const { error } = await searchParams;

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      quizId: true,
      text: true,
      explanation: true,
      points: true,
      quiz: { select: { id: true, title: true } },
      options: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: { id: true, text: true, isCorrect: true },
      },
    },
  });

  if (!question || question.quizId !== quizId) notFound();

  const correctCount = question.options.filter((option) => option.isCorrect).length;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <Link
          href={`/admin/quizzes/${quizId}`}
          className="text-sm font-semibold text-brand-600 hover:underline"
        >
          ← {question.quiz.title}
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Edit question</h1>
      </div>

      <ErrorBanner message={error} />

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold">Question</h2>
        <form action={updateQuestion} className="space-y-4">
          <input type="hidden" name="quizId" value={quizId} />
          <input type="hidden" name="questionId" value={question.id} />
          <div>
            <label className="label" htmlFor="text">
              Question text
            </label>
            <textarea
              id="text"
              name="text"
              className="input min-h-20"
              defaultValue={question.text}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="explanation">
                Explanation <span className="text-slate-400">(optional)</span>
              </label>
              <input
                id="explanation"
                name="explanation"
                className="input"
                defaultValue={question.explanation ?? ""}
              />
            </div>
            <div>
              <label className="label" htmlFor="points">
                Points
              </label>
              <input
                id="points"
                name="points"
                type="number"
                min={1}
                className="input"
                defaultValue={question.points}
              />
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <div className="flex gap-2">
              <Link href={`/admin/quizzes/${quizId}`} className="btn-secondary">
                Back
              </Link>
              <button type="submit" className="btn-primary">
                Save question
              </button>
            </div>
          </div>
        </form>

        <form action={deleteQuestion} className="border-t border-slate-100 pt-4">
          <input type="hidden" name="quizId" value={quizId} />
          <input type="hidden" name="questionId" value={question.id} />
          <button type="submit" className="btn-danger">
            Delete this question
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight">
            Options <span className="text-slate-400">({question.options.length})</span>
          </h2>
          <span
            className={
              correctCount === 1
                ? "badge bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "badge bg-amber-50 text-amber-700 ring-amber-200"
            }
          >
            {correctCount === 1 ? "Exactly one correct answer" : `${correctCount} correct answers`}
          </span>
        </div>

        {question.options.length === 0 ? (
          <div className="card text-center text-slate-500">No options yet. Add at least two.</div>
        ) : (
          <ul className="space-y-3">
            {question.options.map((option) => (
              <li
                key={option.id}
                className={`card flex flex-wrap items-center gap-3 ${
                  option.isCorrect ? "border-emerald-300 bg-emerald-50/40" : ""
                }`}
              >
                <form action={updateOption} className="flex min-w-0 flex-1 items-center gap-2">
                  <input type="hidden" name="quizId" value={quizId} />
                  <input type="hidden" name="questionId" value={question.id} />
                  <input type="hidden" name="optionId" value={option.id} />
                  <input name="text" className="input" defaultValue={option.text} required />
                  <button type="submit" className="btn-secondary shrink-0 px-3 py-1.5">
                    Save
                  </button>
                </form>

                <div className="flex shrink-0 items-center gap-2">
                  {option.isCorrect ? (
                    <span className="badge bg-emerald-100 text-emerald-700 ring-emerald-200">
                      ✓ Correct
                    </span>
                  ) : (
                    <form action={setCorrectOption}>
                      <input type="hidden" name="quizId" value={quizId} />
                      <input type="hidden" name="questionId" value={question.id} />
                      <input type="hidden" name="optionId" value={option.id} />
                      <button type="submit" className="btn-secondary px-3 py-1.5">
                        Mark correct
                      </button>
                    </form>
                  )}
                  <form action={deleteOption}>
                    <input type="hidden" name="quizId" value={quizId} />
                    <input type="hidden" name="questionId" value={question.id} />
                    <input type="hidden" name="optionId" value={option.id} />
                    <button type="submit" className="btn-danger px-3 py-1.5">
                      Delete
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form action={addOption} className="card space-y-3">
          <h3 className="text-base font-semibold">Add an option</h3>
          <input type="hidden" name="quizId" value={quizId} />
          <input type="hidden" name="questionId" value={question.id} />
          <div className="flex gap-2">
            <input name="text" className="input" placeholder="Option text" required />
            <button type="submit" className="btn-primary shrink-0">
              Add option
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
