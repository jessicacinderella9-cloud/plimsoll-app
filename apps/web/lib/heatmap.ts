import {
  DEFAULT_MAX_AGE_SECONDS,
  DEFAULT_MIN_BPS,
  bpsToPercent,
  coverageStatus,
  type CoverageStatus,
} from "@plimsoll/sdk";

const DAY_SECONDS = 86_400;
const MIN_DAYS = 1;
const MAX_DAYS = 732;

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const STATUS_LABELS: Record<CoverageStatus, string> = {
  covered: "Fully backed",
  under: "Under-backed",
  stale: "Report stale",
  unknown: "No data",
};

/** Statuses shown in the heatmap legend, in display order. */
export const HEATMAP_STATUSES: readonly CoverageStatus[] = [
  "covered",
  "under",
  "stale",
  "unknown",
];

export interface HeatmapPoint {
  /** Unix seconds (UTC). */
  t: number;
  /** Coverage ratio in basis points, or null when supply was unknown. */
  bps: number | null;
}

export interface HeatmapCell {
  /** YYYY-MM-DD in UTC. */
  date: string;
  /** Unix seconds at 00:00 UTC on that day. */
  t: number;
  /** Ratio from the latest report on or before that day, or null. */
  bps: number | null;
  status: CoverageStatus;
}

export interface HeatmapWeek {
  /** Seven slots, Monday first; null marks padding outside the window. */
  cells: (HeatmapCell | null)[];
}

export interface HeatmapMonth {
  weekIndex: number;
  label: string;
}

export interface HeatmapSummary {
  covered: number;
  under: number;
  stale: number;
  unknown: number;
}

export interface CoverageCalendar {
  weeks: HeatmapWeek[];
  months: HeatmapMonth[];
  summary: HeatmapSummary;
}

export interface CalendarOptions {
  /** Number of days to cover, ending on the end day. Default 365. */
  days?: number;
  /** End of the window in unix seconds. Defaults to now. */
  endSecs?: number;
  maxAgeSeconds?: number;
  minBps?: number;
}

/** Start of the UTC day that contains `secs`. */
export function utcDayStart(secs: number): number {
  return Math.floor(secs / DAY_SECONDS) * DAY_SECONDS;
}

/** Formats unix seconds as YYYY-MM-DD in UTC. */
export function isoDate(daySecs: number): string {
  return new Date(daySecs * 1000).toISOString().slice(0, 10);
}

/**
 * Builds a calendar of daily coverage levels. Each day uses the latest reserve
 * report posted on or before the end of that day (UTC), carried forward, and
 * its status is judged exactly as `is_covered` would judge it at that moment:
 * under 100% is "under", a report older than the age window is "stale", and a
 * day before the first report is "unknown".
 */
export function buildCoverageCalendar(
  points: HeatmapPoint[],
  options: CalendarOptions = {},
): CoverageCalendar {
  const requestedDays = Math.floor(options.days ?? 365);
  const days = Math.min(
    Math.max(Number.isFinite(requestedDays) ? requestedDays : 365, MIN_DAYS),
    MAX_DAYS,
  );
  const endSecs = options.endSecs ?? Math.floor(Date.now() / 1000);
  const endDay = utcDayStart(endSecs);
  const startDay = endDay - (days - 1) * DAY_SECONDS;
  const maxAgeSeconds = options.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;
  const minBps = options.minBps ?? DEFAULT_MIN_BPS;

  const sorted = points
    .filter((p): p is { t: number; bps: number } => Number.isFinite(p.t) && p.bps !== null)
    .filter((p) => Number.isFinite(p.bps))
    .sort((a, b) => a.t - b.t);

  const cells: HeatmapCell[] = [];
  let cursor = 0;
  let latest: { t: number; bps: number } | null = null;
  for (let day = startDay; day <= endDay; day += DAY_SECONDS) {
    const dayEnd = day + DAY_SECONDS - 1;
    while (cursor < sorted.length && sorted[cursor]!.t <= dayEnd) {
      latest = sorted[cursor]!;
      cursor += 1;
    }
    const bps = latest ? latest.bps : null;
    const status = coverageStatus(
      bps,
      { report: latest ? dayEnd - latest.t : null },
      maxAgeSeconds,
      minBps,
    );
    cells.push({ date: isoDate(day), t: day, bps, status });
  }

  // Monday-first weeks, padded so every week has seven slots.
  const startWeekday = (new Date(startDay * 1000).getUTCDay() + 6) % 7;
  const slots: (HeatmapCell | null)[] = [];
  for (let i = 0; i < startWeekday; i += 1) slots.push(null);
  slots.push(...cells);
  while (slots.length % 7 !== 0) slots.push(null);
  const weeks: HeatmapWeek[] = [];
  for (let i = 0; i < slots.length; i += 7) {
    weeks.push({ cells: slots.slice(i, i + 7) });
  }

  // Label the first week and the week where each month starts.
  const months: HeatmapMonth[] = [];
  let firstCell = true;
  weeks.forEach((week, weekIndex) => {
    for (const cell of week.cells) {
      if (!cell) continue;
      const date = new Date(cell.t * 1000);
      const startsMonth = date.getUTCDate() === 1;
      if ((firstCell || startsMonth) && !months.some((m) => m.weekIndex === weekIndex)) {
        months.push({ weekIndex, label: MONTH_LABELS[date.getUTCMonth()] ?? "" });
      }
      firstCell = false;
    }
  });

  const summary: HeatmapSummary = { covered: 0, under: 0, stale: 0, unknown: 0 };
  for (const cell of cells) summary[cell.status] += 1;

  return { weeks, months, summary };
}

/** Plain-language status label shared with the rest of the app. */
export function heatmapStatusLabel(status: CoverageStatus): string {
  return STATUS_LABELS[status];
}

/** Accessible label and tooltip text for one calendar day. */
export function heatmapCellLabel(cell: HeatmapCell): string {
  if (cell.bps === null || cell.status === "unknown") return `${cell.date}: no report`;
  const pct = bpsToPercent(cell.bps);
  const ratio = pct ? ` (${pct})` : "";
  return `${cell.date}: ${STATUS_LABELS[cell.status]}${ratio}`;
}
