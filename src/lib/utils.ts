export function cn(
  ...classes: Array<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(" ");
}

// Quiz windows are stored as absolute instants (UTC in the database) but shown
// to everyone in India Standard Time (IST, UTC+5:30) so scheduling reads the same
// for organisers and participants. India has no DST, so the offset is fixed.
export const APP_TIME_ZONE = "Asia/Kolkata";
export const APP_TIME_ZONE_LABEL = "IST";
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: APP_TIME_ZONE,
});

export function formatDateTime(value: Date | string): string {
  return `${dateTimeFormatter.format(new Date(value))} ${APP_TIME_ZONE_LABEL}`;
}

/** Parse a value from <input type="datetime-local"> as IST (UTC+5:30). */
export function parseDateTimeLocal(value: string): Date {
  const trimmed = value.trim();
  const hasZone = /(z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  return new Date(hasZone ? trimmed : `${trimmed}:00+05:30`);
}

/** Format a Date for an <input type="datetime-local"> value, in IST. */
export function toDateTimeLocalValue(value: Date | string): string {
  const date = new Date(value);
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}T${pad(
    shifted.getUTCHours()
  )}:${pad(shifted.getUTCMinutes())}`;
}

export function formatDuration(ms: number): string {
  if (ms <= 0) return "00:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
