/**
 * Publication dates retain the calendar date/time written by the author.
 * A string's explicit offset describes the instant, not a request to display
 * yesterday on a UTC build server. Date objects have no original offset, so
 * those use UTC. Never let the build machine's timezone decide a page label.
 */
export function calendarDate(date: Date | string): Date {
  if (date instanceof Date) return date;
  const parts =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(date);
  if (!parts)
    throw new RangeError(
      `Expected an ISO publication date, received "${date}"`,
    );
  const [, year, month, day, hour = "0", minute = "0", second = "0"] = parts;
  return new Date(Date.UTC(+year, +month - 1, +day, +hour, +minute, +second));
}

export const calendarYear = (date: Date | string) =>
  calendarDate(date).getUTCFullYear();

export function formatDate(date: Date | string, format = "%B %d, %Y"): string {
  const d = calendarDate(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  const month = (length: "long" | "short") =>
    new Intl.DateTimeFormat("en-US", {
      month: length,
      timeZone: "UTC",
    }).format(d);
  const values: Record<string, () => string> = {
    "%Y": () => String(d.getUTCFullYear()),
    "%m": () => pad(d.getUTCMonth() + 1),
    "%d": () => pad(d.getUTCDate()),
    "%B": () => month("long"),
    "%b": () => month("short"),
    "%H": () => pad(d.getUTCHours()),
    "%M": () => pad(d.getUTCMinutes()),
    "%S": () => pad(d.getUTCSeconds()),
  };
  return format.replace(/%[YmdBbHMS]/g, (token) => values[token]());
}
