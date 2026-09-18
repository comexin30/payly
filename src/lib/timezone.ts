/**
 * Converts a calendar date (as typed into a <input type="date">, e.g.
 * "2026-09-14") that represents a day in Egypt's local time into the
 * correct UTC ISO timestamp for the start or end of that day. Without
 * this, filtering `orders.created_at` by a bare date string compares
 * against UTC midnight, which is 2-3 hours off from an actual Cairo
 * business day — enough to misattribute orders placed late at night to
 * the wrong day in reports.
 *
 * Uses Intl to read Africa/Cairo's current UTC offset for the given
 * instant, so it keeps working correctly if Egypt's DST rules change
 * again in the future, without needing a timezone database dependency.
 */
export function cairoDayBoundaryUtc(dateStr: string, endOfDay: boolean): string {
  const naiveUtc = new Date(`${dateStr}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    timeZoneName: 'shortOffset',
  }).formatToParts(naiveUtc);

  const offsetLabel = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+2';
  const match = offsetLabel.match(/GMT([+-]\d+)(?::(\d+))?/);
  const offsetHours = match ? parseInt(match[1], 10) : 2;
  const offsetMinutes = match?.[2] ? parseInt(match[2], 10) : 0;
  const totalOffsetMs = (offsetHours * 60 + Math.sign(offsetHours || 1) * offsetMinutes) * 60 * 1000;

  return new Date(naiveUtc.getTime() - totalOffsetMs).toISOString();
}
