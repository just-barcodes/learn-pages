import type { ReactNode } from "react";
import { OwnPolicy } from "../components/OwnPolicy";
import { Code } from "../components/Code";
import { Note } from "../components/Note";
import { Section } from "../components/Section";
import {
  BROWSER_COMPAT_DATA,
  BROWSER_COMPAT_DATA_RELEASE,
  CSP_IS_DEAD,
  NONCE_HIDING,
  REPORTING_SPEC,
  SPEC,
  TRUSTED_TYPES_SPEC,
} from "./links";
import { PolicyCode } from "../components/PolicyCode";

const TT_HEADER = `require-trusted-types-for 'script'; trusted-types sanitize`;

const TT_CODE = `import DOMPurify from "dompurify";

const sanitize = trustedTypes.createPolicy("sanitize", {
  createHTML: (input) => DOMPurify.sanitize(input),
});

review.innerHTML = userText;                       // TypeError: a plain string
review.innerHTML = sanitize.createHTML(userText);  // allowed: a TrustedHTML value`;

const TT_ERROR = `Uncaught TypeError: Failed to set the 'innerHTML' property on 'Element':
This document requires 'TrustedHTML' assignment.`;

export function TrustedTypesSection() {
  return (
    <Section id="trusted-types">
      <p>
        Nonces stop injected scripts from running. They do nothing against DOM XSS, where your own
        trusted script writes attacker data into a dangerous sink: <code>innerHTML</code>,{" "}
        <code>outerHTML</code>, <code>insertAdjacentHTML</code>, <code>document.write</code>,{" "}
        <code>DOMParser.parseFromString</code>, a script element&rsquo;s <code>src</code> or{" "}
        <code>text</code>, <code>eval</code> and <code>setTimeout</code> with a string.
      </p>
      <p>
        <code>require-trusted-types-for &apos;script&apos;</code> makes those sinks reject plain
        strings. They accept only typed values (<code>TrustedHTML</code>, <code>TrustedScript</code>
        , <code>TrustedScriptURL</code>) created by a <em>policy</em>: an object whose functions
        hold your sanitizing code in one place. <code>trusted-types</code> lists the policy names
        the page can create.
      </p>
      <PolicyCode header="Content-Security-Policy" serializedPolicy={TT_HEADER} />
      <Code>{TT_CODE}</Code>
      <p>Assigning a string throws. In Chrome:</p>
      <Code>{TT_ERROR}</Code>
      <ul>
        <li>
          <code>trusted-types &apos;none&apos;</code> forbids creating any policy.{" "}
          <code>&apos;allow-duplicates&apos;</code> allows two policies with the same name.
        </li>
        <li>
          A policy named <code>default</code> is called for every plain string that reaches a sink.
          It makes migration easier but weakens the guarantee, because whatever it returns is
          trusted.
        </li>
        <li>
          Roll it out like any other directive, in <code>Content-Security-Policy-Report-Only</code>{" "}
          first. Its violations report <code>require-trusted-types-for</code> as the{" "}
          <code>effectiveDirective</code>.
        </li>
        <li>
          Supported in Chrome 83, Safari 26 and Firefox 148. Older browsers ignore the directives,
          but they also have no <code>trustedTypes</code> object, so the code above throws there.
          Check for <code>window.trustedTypes</code> before creating a policy, or load a polyfill.
        </li>
      </ul>
    </Section>
  );
}

const PITFALLS: { title: string; body: ReactNode }[] = [
  {
    title: "Unquoted keywords",
    body: (
      <>
        <code>script-src self</code> allows a host named <code>self</code>. Keywords, nonces and
        hashes need single quotes; hosts and schemes must not have them.
      </>
    ),
  },
  {
    title: "Curly quotes from a document",
    body: (
      <>
        <code>‘self’</code> is non-ASCII, and the browser drops the whole directive. If that was{" "}
        <code>script-src</code>, scripts fall back to <code>default-src</code> or become
        unrestricted.
      </>
    ),
  },
  {
    title: "Expecting default-src to cover everything",
    body: (
      <>
        It covers fetch directives only. <code>base-uri</code>, <code>form-action</code>,{" "}
        <code>frame-ancestors</code>, <code>sandbox</code> and the Trusted Types directives have to
        be set on their own.
      </>
    ),
  },
  {
    title: "Expecting directives to merge",
    body: (
      <>
        <code>default-src &apos;self&apos;; script-src https://cdn.example.net</code> does not allow
        scripts from <code>&apos;self&apos;</code>. The most specific directive that is set replaces
        the fallback entirely.
      </>
    ),
  },
  {
    title: "Trusting * to cover data: and blob:",
    body: (
      <>
        <code>*</code> matches <code>http:</code> and <code>https:</code> URLs. Images from{" "}
        <code>data:</code> and workers from <code>blob:</code> need those schemes listed.
      </>
    ),
  },
  {
    title: "Assuming 'self' covers subdomains",
    body: (
      <>
        <code>&apos;self&apos;</code> is one origin. <code>cdn.shop.example</code> needs its own
        entry or <code>*.shop.example</code>, which in turn does not match <code>shop.example</code>
        .
      </>
    ),
  },
  {
    title: "Static or cached nonces",
    body: (
      <>
        A nonce that does not change per response is visible to anyone who loads the page, so
        injected markup can copy it. Check that your CDN and service worker do not cache HTML that
        carries one.
      </>
    ),
  },
  {
    title: "A <meta> policy with header-only directives",
    body: (
      <>
        <code>frame-ancestors</code>, <code>report-uri</code> and <code>sandbox</code> are ignored
        in <code>&lt;meta&gt;</code>, report-only does not exist there, and the policy only applies
        to content after the element.
      </>
    ),
  },
  {
    title: "Adding a second policy to relax the first",
    body: (
      <>
        Two <code>Content-Security-Policy</code> headers are two policies, and both must allow an
        action. A proxy that appends its own header can only make things stricter, often by
        accident.
      </>
    ),
  },
  {
    title: "Path allowlists as a security boundary",
    body: (
      <>
        <code>https://cdn.example.net/our-app/</code> looks narrow, but after a redirect the path is
        not checked. An open redirect on an allowed host leads to any other file on any allowed
        host.
      </>
    ),
  },
  {
    title: "Treating 'unsafe-inline' for styles as harmless",
    body: (
      <>
        Injected CSS cannot run script, but attribute selectors with background URLs can leak values
        such as CSRF tokens to a server the attacker controls. Locking down <code>img-src</code> and{" "}
        <code>style-src</code> limits that.
      </>
    ),
  },
  {
    title: "CSP instead of escaping",
    body: (
      <>
        Escaping output for its context and using safe DOM APIs prevent injection. CSP limits the
        damage when one of them is missed, so a site needs both.
      </>
    ),
  },
];

export function PitfallsSection() {
  return (
    <Section id="pitfalls">
      <dl className="pitfalls">
        {PITFALLS.map((p) => (
          <div key={p.title} className="pitfall">
            <dt>{p.title}</dt>
            <dd>{p.body}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

export function ThisPageSection() {
  return (
    <Section id="this-page">
      <p>
        This page runs under the policy below, read at runtime from its own{" "}
        <code>&lt;meta&gt;</code> element. The site is static and cannot set response headers, so
        the policy has no <code>frame-ancestors</code> and no reporting endpoint. The hash allows
        the one inline script, which applies your theme choice before the first paint.
      </p>
      <OwnPolicy />
      <Note label="Check it">
        Open the developer tools console and run{" "}
        <code>document.body.innerHTML = &quot;x&quot;</code>. In a browser with Trusted Types, the
        assignment is rejected and nothing on the page changes.
      </Note>
    </Section>
  );
}

const SOURCES: { href: string; title: string; note: string }[] = [
  {
    href: SPEC,
    title: "Content Security Policy Level 3",
    note: "W3C Editor’s Draft. The algorithms the playground follows.",
  },
  {
    href: TRUSTED_TYPES_SPEC,
    title: "Trusted Types",
    note: "W3C Editor’s Draft.",
  },
  {
    href: REPORTING_SPEC,
    title: "Reporting API",
    note: "Reporting-Endpoints and report delivery.",
  },
  {
    href: NONCE_HIDING,
    title: "HTML Standard: nonce attributes",
    note: "How the browser hides nonces from the DOM.",
  },
  {
    href: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP",
    title: "MDN: Content Security Policy guide",
    note: "Guide and per-directive reference.",
  },
  {
    href: BROWSER_COMPAT_DATA,
    title: "MDN browser-compat-data",
    note: `Browser versions on this page, release ${BROWSER_COMPAT_DATA_RELEASE}.`,
  },
  {
    href: "https://web.dev/articles/strict-csp",
    title: "web.dev: Mitigate XSS with a strict CSP",
    note: "Google’s rollout guide for nonce- and hash-based policies.",
  },
  {
    href: CSP_IS_DEAD,
    title: "CSP Is Dead, Long Live CSP!",
    note: "Weichselbaum, Spagnuolo, Lekies, Janc, ACM CCS 2016.",
  },
  {
    href: "https://csp-evaluator.withgoogle.com/",
    title: "CSP Evaluator",
    note: "Checks a policy for known bypasses.",
  },
];

export function SourcesSection() {
  return (
    <Section id="sources">
      <ul className="sources">
        {SOURCES.map((s) => (
          <li key={s.href}>
            <a href={s.href}>{s.title}</a> <span className="muted">{s.note}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
