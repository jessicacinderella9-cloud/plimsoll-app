"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  HEATMAP_STATUSES,
  buildCoverageCalendar,
  heatmapCellLabel,
  heatmapStatusLabel,
  type HeatmapCell,
  type HeatmapPoint,
} from "@/lib/heatmap";

/**
 * Calendar view of daily coverage levels: one column per ISO week (Monday at
 * the top) and one square per UTC day. Each day takes the latest report on or
 * before that day, carried forward, so stale periods are visible too.
 *
 * Keyboard: the grid is a single tab stop. Arrow keys move between days,
 * Home/End jump to the ends of the window, and the focused day's reading
 * appears below the calendar.
 */
export function CoverageHeatmap({
  points,
  days = 365,
  endSecs,
  maxAgeSeconds,
  minBps,
}: {
  points: HeatmapPoint[];
  days?: number;
  endSecs?: number;
  maxAgeSeconds?: number;
  minBps?: number;
}) {
  const calendar = useMemo(
    () => buildCoverageCalendar(points, { days, endSecs, maxAgeSeconds, minBps }),
    [points, days, endSecs, maxAgeSeconds, minBps],
  );

  const cells = useMemo(
    () => calendar.weeks.flat().filter((c): c is HeatmapCell => c !== null),
    [calendar],
  );
  const slots = useMemo(() => calendar.weeks.flat(), [calendar]);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const refs = useRef(new Map<string, HTMLButtonElement>());

  const activeIndex = useMemo(() => {
    if (cells.length === 0) return -1;
    if (activeDate !== null) {
      const found = cells.findIndex((c) => c.date === activeDate);
      if (found !== -1) return found;
    }
    for (let i = cells.length - 1; i >= 0; i -= 1) {
      if (cells[i]!.status !== "unknown") return i;
    }
    return cells.length - 1;
  }, [cells, activeDate]);
  const activeCell = activeIndex >= 0 ? cells[activeIndex] : undefined;
  const hasData = cells.some((c) => c.status !== "unknown");

  const focusCell = (index: number) => {
    const cell = cells[index];
    if (!cell) return;
    setActiveDate(cell.date);
    refs.current.get(cell.date)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (activeIndex < 0) return;
    const last = cells.length - 1;
    let next = activeIndex;
    switch (event.key) {
      case "ArrowRight":
        next = activeIndex + 7;
        break;
      case "ArrowLeft":
        next = activeIndex - 7;
        break;
      case "ArrowDown":
        next = activeIndex + 1;
        break;
      case "ArrowUp":
        next = activeIndex - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    focusCell(Math.min(Math.max(next, 0), last));
  };

  if (cells.length === 0 || !hasData) {
    return (
      <p className="notice notice-info">
        No coverage reports in this calendar window yet. The heatmap fills in as reserve reports are
        posted.
      </p>
    );
  }

  const weeks = calendar.weeks.length;

  return (
    <div className="heatmap mt" role="group" aria-label="Daily coverage calendar">
      <div className="heatmap-scroll">
        <div className="heatmap-calendar">
          <span aria-hidden="true" />
          <div
            className="heatmap-months"
            aria-hidden="true"
            style={{ gridTemplateColumns: `repeat(${weeks}, var(--heatmap-cell))` }}
          >
            {calendar.months.map((month) => (
              <span
                key={`${month.weekIndex}-${month.label}`}
                style={{ gridColumn: month.weekIndex + 1 }}
              >
                {month.label}
              </span>
            ))}
          </div>
          <div className="heatmap-weekdays" aria-hidden="true">
            <span style={{ gridRow: 1 }}>Mon</span>
            <span style={{ gridRow: 3 }}>Wed</span>
            <span style={{ gridRow: 5 }}>Fri</span>
          </div>
          <div
            className="heatmap-grid"
            style={{ gridTemplateColumns: `repeat(${weeks}, var(--heatmap-cell))` }}
            onKeyDown={onKeyDown}
          >
            {slots.map((cell, index) =>
              cell ? (
                <button
                  key={cell.date}
                  ref={(el) => {
                    if (el) refs.current.set(cell.date, el);
                    else refs.current.delete(cell.date);
                  }}
                  type="button"
                  className="heatmap-cell"
                  data-status={cell.status}
                  data-active={activeCell?.date === cell.date ? "true" : "false"}
                  tabIndex={activeCell?.date === cell.date ? 0 : -1}
                  aria-label={heatmapCellLabel(cell)}
                  title={heatmapCellLabel(cell)}
                  onClick={() => setActiveDate(cell.date)}
                />
              ) : (
                <span key={`pad-${index}`} className="heatmap-pad" aria-hidden="true" />
              ),
            )}
          </div>
        </div>
      </div>
      <ul className="heatmap-legend">
        {HEATMAP_STATUSES.map((status) => (
          <li key={status}>
            <span className="heatmap-swatch" data-status={status} aria-hidden="true" />
            {heatmapStatusLabel(status)}
          </li>
        ))}
      </ul>
      <p className="heatmap-detail sub">
        {activeCell ? `${heatmapCellLabel(activeCell)}. ` : ""}
        Use the arrow keys to move between days.
      </p>
    </div>
  );
}
