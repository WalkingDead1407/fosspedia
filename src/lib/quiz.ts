export type QuizPhase = "DRAFT" | "UPCOMING" | "LIVE" | "ENDED" | "ARCHIVED";

export type QuizWindow = {
  startAt: Date | string;
  endAt: Date | string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};

export function getQuizPhase(
  quiz: QuizWindow,
  now: Date = new Date()
): QuizPhase {
  if (quiz.status === "DRAFT") return "DRAFT";
  if (quiz.status === "ARCHIVED") return "ARCHIVED";
  const start = new Date(quiz.startAt);
  const end = new Date(quiz.endAt);
  if (now < start) return "UPCOMING";
  if (now > end) return "ENDED";
  return "LIVE";
}

/** Results (correct answers / scores) are only visible after the window closes. */
export function areResultsReleased(
  quiz: QuizWindow,
  now: Date = new Date()
): boolean {
  if (quiz.status === "DRAFT") return false;
  return now > new Date(quiz.endAt);
}

export function canTakeQuiz(quiz: QuizWindow, now: Date = new Date()): boolean {
  return getQuizPhase(quiz, now) === "LIVE";
}

export const PHASE_LABEL: Record<QuizPhase, string> = {
  DRAFT: "Draft",
  UPCOMING: "Upcoming",
  LIVE: "Live",
  ENDED: "Ended",
  ARCHIVED: "Archived",
};

export const PHASE_BADGE: Record<QuizPhase, string> = {
  DRAFT: "bg-slate-100 text-slate-700 ring-slate-200",
  UPCOMING: "bg-amber-50 text-amber-700 ring-amber-200",
  LIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ENDED: "bg-slate-100 text-slate-600 ring-slate-200",
  ARCHIVED: "bg-slate-100 text-slate-500 ring-slate-200",
};
