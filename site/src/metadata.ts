import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const STATUSES = ["live", "draft"] as const;

export interface PageMeta {
  /** Folder name under pages/, which is also the URL path segment. */
  slug: string;
  title: string;
  summary: string;
  audience: string;
  status: (typeof STATUSES)[number];
}

const TEXT_FIELDS = ["title", "summary", "audience"] as const;

/** Validate the parsed content of one page.json. Throws with the slug on any problem. */
export function parseMeta(slug: string, raw: unknown): PageMeta {
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`pages/${slug}/page.json: expected an object`);
  }
  const record = raw as Record<string, unknown>;
  for (const field of TEXT_FIELDS) {
    const value = record[field];
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`pages/${slug}/page.json: "${field}" must be a non-empty string`);
    }
  }
  const status = STATUSES.find((s) => s === record.status);
  if (!status) {
    throw new Error(`pages/${slug}/page.json: "status" must be one of ${STATUSES.join(", ")}`);
  }
  return {
    slug,
    title: record.title as string,
    summary: record.summary as string,
    audience: record.audience as string,
    status,
  };
}

/** Read page.json from every folder under pagesDir, sorted by slug. */
export function readPages(pagesDir: string): PageMeta[] {
  if (!existsSync(pagesDir)) return [];
  return readdirSync(pagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((slug) => {
      const file = join(pagesDir, slug, "page.json");
      if (!existsSync(file)) throw new Error(`pages/${slug}/page.json is missing`);
      return parseMeta(slug, JSON.parse(readFileSync(file, "utf8")));
    });
}
