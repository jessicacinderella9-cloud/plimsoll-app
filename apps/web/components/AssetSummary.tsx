"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { bpsToPercent } from "@plimsoll/sdk";
import {
  assetSummaryLabel,
  assetSummaryStatusLabel,
  sameAssetSummary,
  type AssetSummary,
} from "@/lib/asset-summary";

const SummaryContext = createContext<AssetSummary | null>(null);
const PublishContext = createContext<((summary: AssetSummary | null) => void) | null>(null);

/**
 * Shares the current asset page's summary with the sticky header. The header
 * and the page are siblings, so the page publishes the summary it already has
 * instead of the header fetching the asset again.
 */
export function AssetSummaryProvider({ children }: { children: ReactNode }) {
  const [summary, setSummary] = useState<AssetSummary | null>(null);
  const publish = useCallback((next: AssetSummary | null) => {
    setSummary((prev) => (sameAssetSummary(prev, next) ? prev : next));
  }, []);
  return (
    <PublishContext.Provider value={publish}>
      <SummaryContext.Provider value={summary}>{children}</SummaryContext.Provider>
    </PublishContext.Provider>
  );
}

export function useAssetSummary(): AssetSummary | null {
  return useContext(SummaryContext);
}

/** Publishes the asset summary while the calling component is mounted. */
export function usePublishAssetSummary(summary: AssetSummary | null): void {
  const publish = useContext(PublishContext);
  const sac = summary?.sac ?? null;
  const code = summary?.code ?? null;
  const bps = summary?.bps ?? null;
  const status = summary?.status ?? null;

  useEffect(() => {
    if (!publish) return;
    if (sac === null || code === null || status === null) {
      publish(null);
      return;
    }
    publish({ sac, code, bps: bps ?? undefined, status });
  }, [publish, sac, code, bps, status]);

  useEffect(() => {
    if (!publish) return;
    return () => publish(null);
  }, [publish]);
}

/**
 * Scroll-aware asset summary in the sticky header. Shows `fallback` (the
 * network pill) until the asset page's title anchor "asset-summary-anchor"
 * has scrolled under the header, then swaps in a compact link with the code,
 * coverage ratio and status. No layout shift: the slot keeps one line and
 * both items are the same height.
 */
export function StickyAssetSummary({ fallback }: { fallback: ReactNode }) {
  const summary = useAssetSummary();
  const slot = useRef<HTMLSpanElement>(null);
  const [scrolledPast, setScrolledPast] = useState(false);

  useEffect(() => {
    if (!summary) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const anchor = document.getElementById("asset-summary-anchor");
      const header = slot.current?.closest("header");
      const headerHeight = header?.getBoundingClientRect().height ?? 64;
      if (!anchor) {
        setScrolledPast(window.scrollY > 160);
        return;
      }
      setScrolledPast(anchor.getBoundingClientRect().bottom <= headerHeight);
    };
    const onScroll = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [summary]);

  const active = summary !== null && scrolledPast;
  const ratio = summary && summary.bps !== undefined ? bpsToPercent(summary.bps) : null;

  return (
    <span ref={slot} className="sticky-summary-slot">
      {active && summary ? (
        <Link
          href={`/asset/?sac=${encodeURIComponent(summary.sac)}`}
          className="sticky-asset-summary"
          aria-label={assetSummaryLabel(summary)}
          title={assetSummaryLabel(summary)}
        >
          <span className="sticky-asset-code">{summary.code}</span>
          {ratio ? <span className="sticky-asset-ratio">{ratio}</span> : null}
          <span className={`pill pill-${summary.status} sticky-asset-status`}>
            <span className="sticky-status-dot" aria-hidden="true" />
            <span className="sticky-status-text">{assetSummaryStatusLabel(summary.status)}</span>
          </span>
        </Link>
      ) : (
        fallback
      )}
    </span>
  );
}
