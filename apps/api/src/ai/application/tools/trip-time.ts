const DAY_MINUTES = 24 * 60;
const MINUTE_MS = 60_000;

/** Wall clock time as HH:MM, the form in which the model reads and writes times. */
export const clockTime = (at: Date, timeZone: string): string =>
  at.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });

const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};

/** The next moment at which clocks in the time zone show this time. */
export function nextOccurrence(time: string, timeZone: string, now: Date): Date {
  const wait = toMinutes(time) - toMinutes(clockTime(now, timeZone));
  const startOfMinute = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS;
  const estimate = startOfMinute + (wait > 0 ? wait : wait + DAY_MINUTES) * MINUTE_MS;
  // Corrects the result when the clocks change in between.
  const shown = toMinutes(clockTime(new Date(estimate), timeZone));
  const shift = ((toMinutes(time) - shown + DAY_MINUTES * 1.5) % DAY_MINUTES) - DAY_MINUTES / 2;
  return new Date(estimate + shift * MINUTE_MS);
}

const HALF_DAY_MS = 12 * 60 * MINUTE_MS;

const localDate = (at: Date, timeZone: string) => at.toLocaleDateString('en-CA', { timeZone });

/**
 * The moment meant by a clock time, or nothing when it has already passed today. Without a day,
 * a time early tomorrow is accepted, because at 11 pm "by 12:30" can only mean the coming night.
 */
export function resolveTime(
  time: string,
  day: 'today' | 'tomorrow' | null,
  timeZone: string,
  now: Date,
): Date | undefined {
  if (day === 'tomorrow') {
    const midnight = nextOccurrence('00:00', timeZone, now);
    // One minute earlier, so that midnight itself is found too.
    return nextOccurrence(time, timeZone, new Date(midnight.getTime() - MINUTE_MS));
  }
  const next = nextOccurrence(time, timeZone, now);
  const isToday = localDate(next, timeZone) === localDate(now, timeZone);
  const isSoon = day === null && next.getTime() - now.getTime() <= HALF_DAY_MS;
  return isToday || isSoon ? next : undefined;
}

/** HH:MM as people read it, such as "6:00 PM". */
export function spokenTime(time: string): string {
  const minutes = toMinutes(time);
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
