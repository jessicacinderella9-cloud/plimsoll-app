import { bpsToPercent, type CoverageStatus } from "@plimsoll/sdk";

/** Compact asset summary shown in the sticky header once the title scrolls away. */
export interface AssetSummary {
  sac: string;
  code: string;
  bps?: number;
  status: CoverageStatus;
}

const STATUS_LABELS: Record<CoverageStatus, string> = {
  covered: "Fully backed",
  under: "Under-backed",
  stale: "Report stale",
  unknown: "No data",
};

export function assetSummaryStatusLabel(status: CoverageStatus): string {
  return STATUS_LABELS[status];
}

/** Accessible name for the sticky asset summary link. */
export function assetSummaryLabel(summary: AssetSummary): string {
  const ratio = summary.bps === undefined ? null : bpsToPercent(summary.bps);
  const status = STATUS_LABELS[summary.status];
  return `${summary.code} coverage: ${ratio ?? "no ratio"}, ${status}. Open the asset page.`;
}

/** True when two summaries render identically, so the header need not re-render. */
export function sameAssetSummary(a: AssetSummary | null, b: AssetSummary | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.sac === b.sac && a.code === b.code && a.bps === b.bps && a.status === b.status;
}
