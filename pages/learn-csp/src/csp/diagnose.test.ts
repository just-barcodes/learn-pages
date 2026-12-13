import { describe, expect, it } from "vitest";
import { diagnose } from "./diagnose";
import { NONCE } from "./sample";

describe("diagnose", () => {
  const messages = (policy: string, delivery: "header" | "meta" = "header") =>
    diagnose(policy, delivery).map((d) => d.message);

  it("flags unquoted keywords", () => {
    expect(messages("script-src self")).toEqual([
      "self without quotes is a host name, not a keyword. Write 'self'.",
    ]);
  });

  it("flags an unquoted nonce and keeps its case in the preview", () => {
    expect(messages("script-src nonce-AbC")).toEqual([
      "nonce-AbC… needs single quotes to be a nonce or hash.",
    ]);
  });

  it("cuts a long unquoted nonce to its first 18 characters", () => {
    const nonce = `nonce-${NONCE}`;
    expect(messages(`script-src ${nonce}`)).toEqual([
      `${nonce.slice(0, 18)}… needs single quotes to be a nonce or hash.`,
    ]);
  });

  it("flags an unquoted hash", () => {
    expect(messages("script-src sha256-abc=")).toEqual([
      "sha256-abc=… needs single quotes to be a nonce or hash.",
    ]);
  });

  it("flags curly quotes", () => {
    expect(messages("script-src ‘self’")).toEqual([
      `"script-src ‘self’" contains curly quotes (‘ ’). The whole directive is dropped: CSP needs straight ASCII quotes (').`,
    ]);
  });

  it("flags duplicates and unknown directives", () => {
    expect(messages("script-src 'self'; script-src *; scrpit-src 'self'")).toEqual([
      "script-src appears twice. Only the first one counts; this one is ignored.",
      "scrpit-src is not a CSP directive. The browser ignores it.",
    ]);
  });

  it("explains that a nonce switches off 'unsafe-inline'", () => {
    expect(messages("script-src 'nonce-abc' 'unsafe-inline'")).toEqual([
      "'unsafe-inline' is ignored in script-src because the list has a nonce or hash. Browsers without CSP 2 still use it, and it allows all inline code there.",
    ]);
  });

  it("explains that 'strict-dynamic' ignores host sources in script-src", () => {
    expect(messages("script-src 'strict-dynamic' https: 'nonce-a'")).toEqual([
      "'strict-dynamic' makes script-src ignore 'self', host and scheme sources for scripts. They only matter to browsers without CSP 3.",
    ]);
  });

  it("says that under default-src the host sources still apply to other resources", () => {
    expect(messages("default-src 'strict-dynamic' https:")).toContain(
      "'strict-dynamic' makes default-src ignore 'self', host and scheme sources for scripts. For scripts they only matter to browsers without CSP 3; they still apply to images, fonts, media, styles, connections, frames, plugins, manifests and workers.",
    );
  });

  it("names only what default-src still decides next to more specific directives", () => {
    expect(
      messages("default-src 'strict-dynamic' https:; img-src 'self'; style-src 'self'"),
    ).toContain(
      "'strict-dynamic' makes default-src ignore 'self', host and scheme sources for scripts. For scripts they only matter to browsers without CSP 3; they still apply to fonts, media, connections, frames, plugins, manifests and workers.",
    );
  });

  it("says host sources only matter to old browsers once closer directives decide everything else", () => {
    const closer =
      "img-src 'self'; font-src 'self'; media-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; manifest-src 'self'; worker-src 'self'";
    expect(messages(`default-src 'strict-dynamic' https:; ${closer}`)).toContain(
      "'strict-dynamic' makes default-src ignore 'self', host and scheme sources for scripts. They only matter to browsers without CSP 3.",
    );
  });

  it("drops frames and workers once child-src decides them", () => {
    expect(messages("default-src 'strict-dynamic' https:; child-src 'self'")).toContain(
      "'strict-dynamic' makes default-src ignore 'self', host and scheme sources for scripts. For scripts they only matter to browsers without CSP 3; they still apply to images, fonts, media, styles, connections, plugins and manifests.",
    );
  });

  it("gives no 'strict-dynamic' note for default-src when script-src decides scripts", () => {
    expect(messages("default-src 'strict-dynamic' https:; script-src 'self'")).toEqual([]);
  });

  it("gives no 'strict-dynamic' note for script-src when script-src-elem decides scripts", () => {
    expect(messages("script-src 'strict-dynamic' https:; script-src-elem 'nonce-a'")).toEqual([]);
  });

  it("keeps the default-src note when the script-src the browser drops is the only closer one", () => {
    expect(messages("default-src 'strict-dynamic' https:; script-src ‘self’")).toContain(
      "'strict-dynamic' makes default-src ignore 'self', host and scheme sources for scripts. For scripts they only matter to browsers without CSP 3; they still apply to images, fonts, media, styles, connections, frames, plugins, manifests and workers.",
    );
  });

  it("does not say 'unsafe-inline' still allows inline styles when style-src decides them", () => {
    expect(
      messages("default-src 'unsafe-inline' 'strict-dynamic'; style-src 'self'; script-src 'self'"),
    ).toEqual([]);
    expect(messages("default-src 'unsafe-inline' 'strict-dynamic'; style-src 'self'")).toContain(
      "'unsafe-inline' is ignored in default-src because the list has 'strict-dynamic'. Browsers without CSP 3 ignore 'strict-dynamic' and still use it.",
    );
  });

  it("does not apply 'strict-dynamic' notes to style-src", () => {
    expect(messages("style-src 'strict-dynamic' 'self' 'unsafe-inline'")).toEqual([]);
  });

  it("notes 'none' combined with other sources and empty values", () => {
    expect(messages("img-src 'none' https:; object-src")).toEqual([
      "'none' has no effect next to other sources in img-src.",
      "object-src has no value, which means the same as 'none'.",
    ]);
  });

  it("accepts frame-ancestors in a header", () => {
    expect(messages("frame-ancestors 'none'", "header")).toEqual([]);
  });

  it("explains 'strict-dynamic' switching off 'unsafe-inline' in script lists", () => {
    expect(messages("script-src-attr 'unsafe-inline' 'strict-dynamic'")).toEqual([
      "'unsafe-inline' is ignored in script-src-attr because the list has 'strict-dynamic'. Browsers without CSP 3 ignore script-src-attr itself.",
    ]);
  });

  it.each(["style-src-elem", "script-src-elem"])(
    "says browsers without CSP 3 ignore %s itself when a nonce switches off 'unsafe-inline'",
    (name) => {
      expect(messages(`${name} 'unsafe-inline' 'nonce-a'`)).toEqual([
        `'unsafe-inline' is ignored in ${name} because the list has a nonce or hash. Browsers without CSP 3 ignore ${name} itself.`,
      ]);
    },
  );

  it.each(["style-src", "default-src"])(
    "explains that a nonce switches off 'unsafe-inline' for every inline type in %s",
    (name) => {
      expect(messages(`${name} 'unsafe-inline' 'nonce-a'`)).toEqual([
        `'unsafe-inline' is ignored in ${name} because the list has a nonce or hash. Browsers without CSP 2 still use it, and it allows all inline code there.`,
      ]);
    },
  );

  it("warns that a comma in a header starts a second policy", () => {
    expect(messages("script-src 'self', object-src 'none'")[0]).toBe(
      "A comma in a header value starts a second policy, and a resource must pass both. This playground checks one policy at a time: test each one on its own.",
    );
    expect(messages("img-src a.example,b.example", "meta")).toEqual([]);
  });

  it("says that default-src with 'strict-dynamic' still allows inline styles", () => {
    expect(messages("default-src 'unsafe-inline' 'strict-dynamic'")).toContain(
      "'unsafe-inline' is ignored for scripts in default-src because the list has 'strict-dynamic', but it still allows inline styles.",
    );
  });

  it("explains that 'strict-dynamic' ignores host sources in script-src-elem", () => {
    expect(messages("script-src-elem 'strict-dynamic' https:")).toEqual([
      "'strict-dynamic' makes script-src-elem ignore 'self', host and scheme sources for scripts. No browser uses them: browsers without CSP 3 ignore script-src-elem itself.",
    ]);
  });

  it.each(["frame-ancestors", "report-uri", "sandbox"])(
    "warns that a <meta> policy ignores %s",
    (name) => {
      expect(messages(`${name} x`, "meta")).toEqual([
        `${name} is ignored in a <meta> policy. Send it as an HTTP header.`,
      ]);
    },
  );

  it("is silent for directives whose value is not a source list", () => {
    expect(
      messages(
        "upgrade-insecure-requests; sandbox allow-scripts; report-to csp; require-trusted-types-for 'script'; trusted-types sanitize",
      ),
    ).toEqual([]);
  });

  it("drops directives with other non-ASCII characters", () => {
    expect(messages("img-src 'self' é.example")).toEqual([
      `"img-src 'self' é.example" contains non-ASCII characters, so the whole directive is dropped.`,
    ]);
  });

  it("treats directive names case-insensitively", () => {
    expect(messages("script-src 'self'; Script-Src *")).toEqual([
      "script-src appears twice. Only the first one counts; this one is ignored.",
    ]);
  });

  it("treats keywords case-insensitively", () => {
    expect(messages("script-src 'NONCE-abc' 'UNSAFE-INLINE'")).toEqual([
      "'unsafe-inline' is ignored in script-src because the list has a nonce or hash. Browsers without CSP 2 still use it, and it allows all inline code there.",
    ]);
  });

  it("warns about a no-break space as a non-ASCII character", () => {
    expect(messages("\u00a0object-src 'none'")).toEqual([
      `"\u00a0object-src 'none'" contains non-ASCII characters, so the whole directive is dropped.`,
    ]);
  });

  it("is silent for a clean strict policy", () => {
    expect(
      messages("script-src 'nonce-abc' 'strict-dynamic'; object-src 'none'; base-uri 'none'"),
    ).toEqual([]);
  });
});
