import { describe, expect, it } from "vitest";
import {
  assetSummaryLabel,
  assetSummaryStatusLabel,
  sameAssetSummary,
  type AssetSummary,
} from "../lib/asset-summary";

const base: AssetSummary = {
  sac: "CCHPT4TEJDPZQDSUVW3NP6A35ROGV4WEFZKT45SKWYCFZSUB7R5HIM7S",
  code: "PUSD",
  bps: 10_500,
  status: "covered",
};

describe("assetSummaryLabel", () => {
  it("names the code, ratio and status in plain language", () => {
    const label = assetSummaryLabel(base);
    expect(label).toBe("PUSD coverage: 105.00%, Fully backed. Open the asset page.");
  });

  it("says there is no ratio when bps is missing", () => {
    const label = assetSummaryLabel({ ...base, bps: undefined, status: "unknown" });
    expect(label).toBe("PUSD coverage: no ratio, No data. Open the asset page.");
  });

  it("maps every status to its label", () => {
    expect(assetSummaryStatusLabel("covered")).toBe("Fully backed");
    expect(assetSummaryStatusLabel("under")).toBe("Under-backed");
    expect(assetSummaryStatusLabel("stale")).toBe("Report stale");
    expect(assetSummaryStatusLabel("unknown")).toBe("No data");
  });
});

describe("sameAssetSummary", () => {
  it("compares by value so identical updates do not re-render the header", () => {
    expect(sameAssetSummary(base, { ...base })).toBe(true);
    expect(sameAssetSummary(base, { ...base, bps: 9_000 })).toBe(false);
    expect(sameAssetSummary(base, { ...base, status: "under" })).toBe(false);
    expect(sameAssetSummary(base, null)).toBe(false);
    expect(sameAssetSummary(null, null)).toBe(true);
  });
});
