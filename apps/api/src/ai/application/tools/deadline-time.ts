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
