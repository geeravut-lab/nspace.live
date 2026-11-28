import "server-only";
import { loadSettings } from "@/lib/settings/server";
import { parseFlags, type FeatureFlag, type FlagState } from "./flags";

export async function loadFlags(opts?: { fresh?: boolean }): Promise<FlagState> {
  return parseFlags((await loadSettings(opts)).flags);
}

export async function featureEnabled(flag: FeatureFlag): Promise<boolean> {
  return (await loadFlags())[flag];
}

/** บรรทัดแรกของ server action — ปิดอยู่ = โยนรหัส err_feature_off */
export async function assertFeature(flag: FeatureFlag): Promise<void> {
  if (!(await featureEnabled(flag))) throw new Error("err_feature_off");
}
