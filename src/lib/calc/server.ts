import "server-only";
import { loadSettings } from "@/lib/settings/server";
import { parseRates, type Rates } from "./finance";

export const loadRates = async (fresh = false): Promise<Rates> => parseRates((await loadSettings({ fresh })).rates);
