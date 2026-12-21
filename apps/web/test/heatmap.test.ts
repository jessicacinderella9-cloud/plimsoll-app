import { describe, expect, it } from "vitest";
import {
  buildCoverageCalendar,
  heatmapCellLabel,
  heatmapStatusLabel,
  isoDate,
  utcDayStart,
  type HeatmapCell,
} from "../lib/heatmap";

const END = Date.UTC(2026, 11, 21, 12, 0, 0) / 1000; // Monday 2026-12-21 12:00 UTC

function cellsByDate(calendar: ReturnType<typeof buildCoverageCalendar>) {
  const map = new Map<string, HeatmapCell>();
  for (const week of calendar.weeks) {
    for (const cell of week.cells) if (cell) map.set(cell.date, cell);
  }
  return map;
}

describe("utcDayStart and isoDate", () => {
  it("floors to midnight UTC and formats the date", () => {
    expect(utcDayStart(END)).toBe(Date.UTC(2026, 11, 21) / 1000);
    expect(isoDate(utcDayStart(END))).toBe("2026-12-21");
  });
});

describe("buildCoverageCalendar", () => {
  it("covers the requested window and pads Monday-first weeks", () => {
    const calendar = buildCoverageCalendar([], { endSecs: END, days: 14 });
    // 2026-12-08 is a Tuesday, so the first week has one pad slot.
    // 1 leading pad + 14 days = 15 slots, padded to 21 (3 weeks).
    expect(calendar.weeks).toHaveLength(3);
    expect(calendar.weeks[0]?.cells).toHaveLength(7);
    expect(calendar.weeks[0]?.cells[0]).toBeNull();
    expect(calendar.weeks[0]?.cells[1]?.date).toBe("2026-12-08");
    expect(calendar.weeks[1]?.cells[0]?.date).toBe("2026-12-14");
    expect(calendar.weeks[2]?.cells[0]?.date).toBe("2026-12-21");
    expect(calendar.summary).toEqual({ covered: 0, under: 0, stale: 0, unknown: 14 });
    const days = calendar.weeks.flatMap((w) => w.cells).filter(Boolean);
    expect(days).toHaveLength(14);
  });

  it("carries the latest report forward and marks fresh cover as covered", () => {
    const reportAt = Date.UTC(2026, 11, 20, 10, 0, 0) / 1000;
    const points = [{ t: reportAt, bps: 10_500 }];
    const calendar = buildCoverageCalendar(points, { endSecs: END, days: 14 });
    const byDate = cellsByDate(calendar);
    expect(byDate.get("2026-12-19")).toMatchObject({ bps: null, status: "unknown" });
    expect(byDate.get("2026-12-20")).toMatchObject({ bps: 10_500, status: "covered" });
    expect(byDate.get("2026-12-21")).toMatchObject({ bps: 10_500, status: "covered" });
    expect(calendar.summary).toEqual({ covered: 2, under: 0, stale: 0, unknown: 12 });
  });

  it("marks under-backed days and turns stale after the age window", () => {
    const reportAt = Date.UTC(2026, 11, 10, 0, 0, 0) / 1000;
    const points = [{ t: reportAt, bps: 9_000 }];
    const calendar = buildCoverageCalendar(points, { endSecs: END, days: 14 });
    const byDate = cellsByDate(calendar);
    expect(byDate.get("2026-12-09")?.status).toBe("unknown");
    expect(byDate.get("2026-12-10")).toMatchObject({ bps: 9_000, status: "under" });
    expect(byDate.get("2026-12-16")?.status).toBe("under");
    expect(byDate.get("2026-12-17")?.status).toBe("stale");
    expect(byDate.get("2026-12-21")?.status).toBe("stale");
  });

  it("uses the newest report on a day and ignores reports after the day", () => {
    const early = Date.UTC(2026, 11, 20, 8, 0, 0) / 1000;
    const late = Date.UTC(2026, 11, 20, 18, 0, 0) / 1000;
    const points = [{ t: late, bps: 10_200 }, { t: early, bps: 9_000 }];
    const calendar = buildCoverageCalendar(points, { endSecs: END, days: 14 });
    const byDate = cellsByDate(calendar);
    expect(byDate.get("2026-12-19")?.status).toBe("unknown");
    expect(byDate.get("2026-12-20")).toMatchObject({ bps: 10_200, status: "covered" });
  });

  it("skips points without a ratio and honours the age window option", () => {
    const reportAt = Date.UTC(2026, 11, 20, 10, 0, 0) / 1000;
    const missingPoints = [{ t: reportAt, bps: null }];
    const missing = buildCoverageCalendar(missingPoints, { endSecs: END, days: 3 });
    expect(missing.summary.unknown).toBe(3);

    const shortPoints = [{ t: reportAt, bps: 12_000 }];
    const shortOptions = { endSecs: END, days: 3, maxAgeSeconds: 3_600 };
    const short = buildCoverageCalendar(shortPoints, shortOptions);
    const byDate = cellsByDate(short);
    expect(byDate.get("2026-12-20")?.status).toBe("stale");
    expect(byDate.get("2026-12-21")?.status).toBe("stale");
  });

  it("labels the first month and every month boundary", () => {
    const later = Date.UTC(2027, 1, 15, 12, 0, 0) / 1000;
    const calendar = buildCoverageCalendar([], { endSecs: later, days: 75 });
    const labels = calendar.months.map((m) => m.label);
    expect(labels).toContain("Dec");
    expect(labels).toContain("Jan");
    expect(labels).toContain("Feb");
    const indices = calendar.months.map((m) => m.weekIndex);
    expect(new Set(indices).size).toBe(indices.length);
  });

  it("formats accessible labels for every status", () => {
    const covered = heatmapCellLabel({
      date: "2026-12-20",
      t: 0,
      bps: 10_500,
      status: "covered",
    });
    const unknown = heatmapCellLabel({
      date: "2026-12-19",
      t: 0,
      bps: null,
      status: "unknown",
    });
    const stale = heatmapCellLabel({ date: "2026-12-17", t: 0, bps: 9_000, status: "stale" });
    expect(covered).toBe("2026-12-20: Fully backed (105.00%)");
    expect(unknown).toBe("2026-12-19: no report");
    expect(stale).toBe("2026-12-17: Report stale (90.00%)");
    expect(heatmapStatusLabel("under")).toBe("Under-backed");
  });
});
