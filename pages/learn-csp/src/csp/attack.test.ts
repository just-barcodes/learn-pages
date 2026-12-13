import { describe, expect, it } from "vitest";
import {
  ATTACK_POLICIES,
  INJECTED_SCRIPT,
  LANE_INDEX,
  SHORT_NONCE_LENGTH,
  stepsFor,
} from "./attack";
import type { AttackPolicy } from "./attack";
import { NONCE, PAGE_URL } from "./sample";

const policy = (id: AttackPolicy["id"]) => {
  const found = ATTACK_POLICIES.find((p) => p.id === id);
  if (!found) throw new Error(id);
  return found;
};
const stepLabelled = (p: AttackPolicy, label: string) => {
  const found = stepsFor(p).find((s) => s.label === label);
  if (!found) throw new Error(`No step ${label}`);
  return found;
};
const ownScriptStep = (p: AttackPolicy) => stepLabelled(p, "Shop's script");
const injectedScriptStep = (p: AttackPolicy) => stepLabelled(p, "Review's script");
const responseStep = (p: AttackPolicy) => stepLabelled(p, "200 OK + review");
const lastStep = (p: AttackPolicy) => stepsFor(p).at(-1)!;

describe("stepsFor", () => {
  it.each(ATTACK_POLICIES.map((p) => p.id))("the shop's own script runs under %s", (id) => {
    expect(ownScriptStep(policy(id)).outcome).toBe("allowed");
  });

  it.each(["none", "unsafe-inline"] as const)(
    "under %s the review's script runs and sends the cookies to evil.example",
    (id) => {
      expect(injectedScriptStep(policy(id)).outcome).toBe("allowed");
      expect(lastStep(policy(id))).toMatchObject({ from: LANE_INDEX.browser, to: LANE_INDEX.evil });
      expect(lastStep(policy(id)).detail).toContain("GET https://evil.example/c?");
      expect(stepsFor(policy(id)).some((s) => s.isReport)).toBe(false);
    },
  );

  it("under the nonce policy the review's script is blocked, with the directive that decided", () => {
    const step = injectedScriptStep(policy("nonce"));
    expect(step.outcome).toBe("blocked");
    expect(step.detail).toContain(
      `Executing inline script violates the following Content Security Policy directive 'script-src 'nonce-${NONCE}''.`,
    );
    expect(step.detail).toContain(`('sha256-${INJECTED_SCRIPT.sha256}')`);
  });

  it("under the nonce policy the browser reports the block to the shop, not to evil.example", () => {
    const steps = stepsFor(policy("nonce"));
    expect(lastStep(policy("nonce"))).toMatchObject({
      from: LANE_INDEX.browser,
      to: LANE_INDEX.shop,
      isReport: true,
    });
    expect(steps.some((s) => s.to === LANE_INDEX.evil)).toBe(false);
  });

  it("the nonce report is a report-uri csp-report for the inline script", () => {
    const detail = lastStep(policy("nonce")).detail;
    expect(detail).toContain("Content-Type: application/csp-report");
    const json = detail.slice(detail.indexOf("{"), detail.lastIndexOf("}") + 1);
    expect(JSON.parse(json)).toMatchObject({
      "csp-report": {
        "document-uri": PAGE_URL,
        "blocked-uri": "inline",
        "effective-directive": "script-src-elem",
        "original-policy": policy("nonce").header,
        disposition: "enforce",
      },
    });
  });

  it("a blocking policy without a reporting directive ends at the blocked script", () => {
    const silent: AttackPolicy = { ...policy("nonce"), header: `script-src 'nonce-${NONCE}'` };
    expect(lastStep(silent)).toMatchObject({ label: "Review's script", outcome: "blocked" });
    expect(stepsFor(silent).some((s) => s.isReport === true || s.to === LANE_INDEX.evil)).toBe(
      false,
    );
  });

  it("only the nonce policy's response puts a nonce on the shop's script", () => {
    expect(responseStep(policy("nonce")).detail).toContain('<script nonce="');
    expect(responseStep(policy("none")).detail).not.toContain("nonce");
    expect(responseStep(policy("unsafe-inline")).detail).not.toContain('<script nonce="');
  });

  it("without a policy the response has no Content-Security-Policy header", () => {
    expect(responseStep(policy("none")).detail).not.toContain("Content-Security-Policy");
  });

  it("the 'unsafe-inline' response shows its header", () => {
    expect(responseStep(policy("unsafe-inline")).detail).toContain(
      "Content-Security-Policy: script-src 'self' 'unsafe-inline'",
    );
  });

  it("the nonce response shows the header with the nonce cut short", () => {
    const detail = responseStep(policy("nonce")).detail;
    expect(detail).toContain(
      `Content-Security-Policy: script-src 'nonce-${NONCE.slice(0, SHORT_NONCE_LENGTH)}…'`,
    );
    expect(detail).not.toContain(NONCE);
  });
});
