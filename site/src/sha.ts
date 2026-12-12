import { execFileSync } from "node:child_process";

/** Commit being built: GITHUB_SHA in Actions, else the checked-out HEAD. */
export function currentCommit(): string {
  return (
    process.env.GITHUB_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
  );
}
