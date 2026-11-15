import { PHASE_BADGE, PHASE_LABEL, type QuizPhase } from "@/lib/quiz";
import { cn } from "@/lib/utils";

export function PhaseBadge({
  phase,
  className,
}: {
  phase: QuizPhase;
  className?: string;
}) {
  return (
    <span className={cn("badge", PHASE_BADGE[phase], className)}>
      {phase === "LIVE" && (
        <span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
      )}
      {PHASE_LABEL[phase]}
    </span>
  );
}
