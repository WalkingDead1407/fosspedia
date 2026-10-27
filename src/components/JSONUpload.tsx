"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { z } from "zod";

import { questionImportSchema } from "@/lib/validation";

type ImportedQuestions = z.infer<typeof questionImportSchema>["questions"];

export default function JsonUploader({
  quizId,
  disabled = false,
  maxSizeMB = 2,
}: {
  quizId: string;
  disabled?: boolean;
  maxSizeMB?: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [questions, setQuestions] = useState<ImportedQuestions | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    setQuestions(null);
    setImportedCount(null);
    setFileName(file.name);

    const maxSizeBytes = maxSizeMB * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setError(`File must be smaller than ${maxSizeMB} MB.`);
      return;
    }

    try {
      const text = await file.text();
      const parsed = questionImportSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        setError(`${issue.path.join(".") || "questions"}: ${issue.message}`);
        return;
      }
      setQuestions(parsed.data.questions);
    } catch {
      setError("Invalid JSON file.");
    }
  }

  async function importQuestions() {
    if (!questions) return;

    setImporting(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/quizzes/${quizId}/questions/import`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questions }),
        }
      );

      const result = (await response.json()) as {
        error?: string;
        imported?: number;
      };

      if (!response.ok) {
        setError(result.error ?? "Could not import questions.");
        return;
      }

      setImportedCount(result.imported ?? questions.length);
      setQuestions(null);
      setFileName("");
      router.refresh();
      setOpen(false);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        Bulk import JSON
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !importing)
              setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="question-import-title"
            className="card w-full max-w-2xl space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="question-import-title"
                  className="text-lg font-semibold"
                >
                  Bulk import questions
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Select a JSON file using the quiz.json structure. Up to{" "}
                  {maxSizeMB} MB and 500 questions.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary px-3 py-1"
                aria-label="Close import dialog"
                disabled={importing}
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>

            <div>
              <label className="label" htmlFor="question-import-file">
                JSON file
              </label>
              <input
                id="question-import-file"
                type="file"
                accept=".json,application/json"
                className="input"
                disabled={importing}
                onChange={handleFileChange}
              />
            </div>

            {fileName && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {fileName}
              </p>
            )}

            {questions && (
              <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <p className="text-sm font-semibold">
                  {questions.length} questions ready to import
                </p>
                <ol className="list-inside list-decimal space-y-2 text-sm">
                  {questions.slice(0, 5).map((question, index) => (
                    <li key={`${index}-${question.text}`}>
                      {question.text}
                      <span className="ml-2 text-slate-500 dark:text-slate-400">
                        ({question.options.length} options · {question.points}{" "}
                        pt{question.points === 1 ? "" : "s"})
                      </span>
                    </li>
                  ))}
                </ol>
                {questions.length > 5 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    and {questions.length - 5} more
                  </p>
                )}
              </div>
            )}

            {error && (
              <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            )}
            {importedCount !== null && (
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                Imported {importedCount} question
                {importedCount === 1 ? "" : "s"}.
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                disabled={importing}
                onClick={() => setOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!questions || importing}
                onClick={importQuestions}
              >
                {importing ? "Importing…" : "Import questions"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
