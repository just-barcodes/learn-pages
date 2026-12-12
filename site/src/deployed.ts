import { setTimeout as sleep } from "node:timers/promises";
import { DRAFTS_DIR, parsePreviews, PREVIEWS_FILE, type Preview } from "./previews.ts";

const FETCH_TIMEOUT_MS = 30 * 1000;
const DEFAULT_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY_MS = 5 * 1000;

export interface RetryOptions {
  attempts?: number;
  retryDelayMs?: number;
}

async function fetchOnce(url: string): Promise<Preview[]> {
  const response = await fetch(url, {
    headers: { "cache-control": "no-cache" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return parsePreviews(await response.json());
}

/**
 * Previews of the current deployment, from its drafts/previews.json. This file is the only
 * record of which folder each preview owns. Empty only if there is none yet (404). Any other
 * failure, including a record that does not validate, is retried, then thrown. The caller
 * decides what a failed read means for the folders.
 */
export async function fetchDeployedPreviews(
  siteUrl: string,
  { attempts = DEFAULT_ATTEMPTS, retryDelayMs = DEFAULT_RETRY_DELAY_MS }: RetryOptions = {},
): Promise<Preview[]> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetchOnce(`${siteUrl}/${DRAFTS_DIR}/${PREVIEWS_FILE}?t=${Date.now()}`);
    } catch (error) {
      if (attempt >= attempts) throw error;
      await sleep(retryDelayMs);
    }
  }
}
