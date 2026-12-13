import { Note } from "../components/Note";
import { PolicyCode } from "../components/PolicyCode";
import { Section, SectionRef } from "../components/Section";
import {
  BROWSER_COMPAT_DATA,
  BROWSER_COMPAT_DATA_RELEASE,
  CSP_DRAFT_DATE,
  SPEC,
  TRUSTED_TYPES_DRAFT_DATE,
  TRUSTED_TYPES_SPEC,
} from "./links";
import { SourceMatcher } from "../components/SourceMatcher";
import { fallbackDirectiveNames } from "../csp/directives";
import { effectiveDirectiveOf } from "../csp/evaluate";
import { NONCE } from "../csp/sample";

function PlainIntroduction() {
  return (
    <section className="masthead__intro" aria-label="CSP in plain words">
      <p>
        Besides text and pictures, a web page contains scripts: small programs that the browser
        downloads and runs, for example to update a shopping cart or check a form. A script that
        runs in a page can read what the page shows and what you type into it, and it can send
        requests to the site in your name.
      </p>
      <p>
        Cross-site scripting (XSS) is when an attacker gets their own script into someone
        else&rsquo;s page. Say a shop shows product reviews and does not clean up what reviewers
        write. An attacker posts a review that contains a script. Every visitor who opens that
        product page runs the script. It can, for example, show a fake login box on that page and
        send what the visitor types to the attacker.
      </p>
      <p>
        Content Security Policy (CSP) lets a site tell the browser which content it expects, such as
        scripts, styles and images. The site sends this policy, a list of rules, in a header: an
        extra line of information that travels with the page, called{" "}
        <code>Content-Security-Policy</code>. For the kinds of content the policy covers, the
        browser blocks what breaks a rule. A site can also ask the browser only to report such
        content, not block it, while it tests a new policy.
      </p>
      <p>
        A rule such as &ldquo;only run scripts from our own server&rdquo; blocks the review&rsquo;s
        script, because the attacker wrote it into the page instead of loading it from the
        shop&rsquo;s server. The flaw in the review page stays, and the shop still has to clean up
        what users write. The <a href={SPEC}>CSP specification</a> calls this
        &ldquo;defense-in-depth&rdquo;: a second layer that &ldquo;reduces the harm that a malicious
        injection can cause&rdquo;.
      </p>
      <p>Where you may meet CSP:</p>
      <ul>
        <li>
          Building or running a site: developers add the header in the application, and operations
          staff set it on the web server or on the CDN, the network of servers that delivers a
          site&rsquo;s files to visitors.
        </li>
        <li>
          Security reports: security scanners such as{" "}
          <a href="https://www.zaproxy.org/docs/alerts/10038/">ZAP</a>, and penetration testers
          (experts paid to try to break in), list a missing header as a finding.
        </li>
        <li>
          Compliance checklists: OWASP, a nonprofit that publishes web security guidance, asks for
          the header in{" "}
          <a href="https://github.com/OWASP/ASVS/blob/master/5.0/en/0x12-V3-Web-Frontend-Security.md">
            requirement 3.4.3
          </a>{" "}
          of its Application Security Verification Standard, version 5.0.
        </li>
        <li>
          The browser&rsquo;s developer console, a panel of messages for developers: a blocked
          script shows up as an error. A directive is one of the policy&rsquo;s rules, and the error
          names the one that blocked the script. In Chrome it reads{" "}
          <q data-testid="console-quote">
            Loading the script &hellip; violates the following Content Security Policy directive
          </q>
          ; older versions said &ldquo;Refused to load the script&rdquo;.
        </li>
      </ul>
    </section>
  );
}

export function Masthead() {
  return (
    <header className="masthead">
      <h1 className="masthead__title">Content Security Policy</h1>
      <PlainIntroduction />
      <p className="masthead__lead">
        A policy is a list of directives: rules the browser applies to every script, style, request
        and frame on a page. This page shows how the browser evaluates those rules, and how to write
        a policy that still holds when an attacker manages to inject markup.
      </p>
      <dl className="facts">
        <div>
          <dt>For</dt>
          <dd>
            Web developers who know HTTP headers, the same-origin policy and CORS. New to CORS?
            Start with <a href="../learn-cors/">CORS, explained</a>.
          </dd>
        </div>
        <div>
          <dt>Covers</dt>
          <dd>
            How a policy is evaluated, <code>script-src</code> with nonces, hashes and{" "}
            <code>&apos;strict-dynamic&apos;</code>, reporting, rollout,{" "}
            <code>frame-ancestors</code>, <code>base-uri</code>, <code>form-action</code> and
            Trusted Types.
          </dd>
        </div>
        <div>
          <dt>Leaves out</dt>
          <dd>
            <code>sandbox</code>, <code>upgrade-insecure-requests</code>, <code>webrtc</code>,
            fenced frames and the <code>csp</code> attribute on iframes (Embedded Enforcement). See{" "}
            <a href="https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy">
              MDN&rsquo;s directive reference
            </a>
            .
          </dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>
            <a href={SPEC}>CSP Level 3</a>, Editor&rsquo;s Draft of {CSP_DRAFT_DATE};{" "}
            <a href={TRUSTED_TYPES_SPEC}>Trusted Types</a>, Editor&rsquo;s Draft of{" "}
            {TRUSTED_TYPES_DRAFT_DATE}. Browser versions from{" "}
            <a href={BROWSER_COMPAT_DATA}>MDN browser-compat-data</a> {BROWSER_COMPAT_DATA_RELEASE}.
          </dd>
        </div>
      </dl>
    </header>
  );
}

// Directives come from the playground's model, so the table and the playground agree.
const CHECKS: { what: string; directive: string }[] = [
  { what: "<script src>, and inline <script> blocks", directive: effectiveDirectiveOf("script") },
  {
    what: 'onclick="…" and other event handler attributes',
    directive: effectiveDirectiveOf("script-attr"),
  },
  { what: 'eval(), new Function(), setTimeout("…")', directive: effectiveDirectiveOf("eval") },
  {
    what: "<link rel=stylesheet>, and inline <style> blocks",
    directive: effectiveDirectiveOf("style"),
  },
  { what: 'style="…" attributes', directive: effectiveDirectiveOf("style-attr") },
  {
    what: "new Worker(), SharedWorker, service workers",
    directive: effectiveDirectiveOf("worker"),
  },
  { what: "<iframe src>", directive: effectiveDirectiveOf("frame") },
  { what: "<img>, favicons, CSS background images", directive: effectiveDirectiveOf("img") },
  {
    what: "fetch(), XMLHttpRequest, WebSocket, EventSource, sendBeacon",
    directive: effectiveDirectiveOf("connect"),
  },
  { what: "<base href>", directive: effectiveDirectiveOf("base") },
  { what: "Form submissions", directive: effectiveDirectiveOf("form") },
  // Not a resource the playground's sample page loads.
  { what: "Being embedded in a frame by another page", directive: "frame-ancestors" },
];

export function MentalModel() {
  return (
    <Section id="model">
      <h3>1. The effective directive decides</h3>
      <p>
        The browser never asks &ldquo;is this URL allowed?&rdquo; in general. It classifies what is
        about to happen, picks the <em>effective directive</em> for it, and walks that
        directive&rsquo;s fallback list. The first directive in that list that the policy sets
        decides. Nothing is merged: if <code>script-src</code> is set, <code>default-src</code> has
        no say over scripts at all.
      </p>
      <div className="table-wrap" role="region" aria-label="Effective directives" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">What happens</th>
              <th scope="col">Fallback list, first set one decides</th>
            </tr>
          </thead>
          <tbody>
            {CHECKS.map((c) => (
              <tr key={c.directive}>
                <td>{c.what}</td>
                <td>
                  {fallbackDirectiveNames(c.directive).map((d, i) => (
                    <span key={d}>
                      {i > 0 && <span className="arrow"> → </span>}
                      <code>{d}</code>
                    </span>
                  ))}
                  {fallbackDirectiveNames(c.directive).length === 1 && (
                    <span className="muted"> (no fallback)</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The last three rows have no fallback: <code>base-uri</code>, <code>form-action</code> and{" "}
        <code>frame-ancestors</code> are not fetch directives, so <code>default-src</code> does not
        cover them. <code>default-src &apos;none&apos;</code> still lets anyone frame your page.
        Source: <a href={`${SPEC}#directive-fallback-list`}>CSP3 § 6.8.3</a>.
      </p>

      <h3>2. Nonces and hashes identify the scripts you sent</h3>
      <p>
        CSP acts after an injection has happened: it limits what the injected markup can do. An
        attacker who can inject HTML can add a <code>&lt;script src&gt;</code> pointing at any URL
        your policy allows, and an inline script if the policy allows inline script. A list of
        trusted hosts only says where code can come from, and those hosts usually serve something
        the attacker can use. A <strong>nonce</strong> is a random value the server puts in one
        response and in that response&rsquo;s script tags. A <strong>hash</strong> matches the exact
        bytes of one script. Injected markup cannot guess the nonce, and it cannot change a script
        without changing its hash. So strict policies use nonces or hashes with{" "}
        <code>&apos;strict-dynamic&apos;</code> instead of host allowlists.
      </p>
    </Section>
  );
}

const EXAMPLE_HEADER = `default-src 'self'; img-src 'self' https://cdn.shop.example data:; script-src 'nonce-${NONCE}' 'strict-dynamic'; object-src 'none'; base-uri 'none'`;

export function Syntax() {
  return (
    <Section id="syntax">
      <p>
        A policy arrives in a response header (or a <code>&lt;meta&gt;</code> element):
      </p>
      <PolicyCode header="Content-Security-Policy" serializedPolicy={EXAMPLE_HEADER} />
      <p>
        The parser (<a href={`${SPEC}#parse-serialized-policy`}>§ 2.2.1</a>) follows a few strict
        rules:
      </p>
      <ul>
        <li>
          Directives are separated by <code>;</code>. The first word is the name, case-insensitive;
          the rest, split on whitespace, is the value.
        </li>
        <li>
          A repeated directive is ignored: <code>script-src a; script-src b</code> means{" "}
          <code>script-src a</code>. Unknown names are ignored too, with a console warning.
        </li>
        <li>
          A directive containing any non-ASCII character is dropped whole. Curly quotes pasted from
          a document (<code>‘self’</code>) delete the directive they are in.
        </li>
        <li>
          A comma in the header value, or a second <code>Content-Security-Policy</code> header,
          starts another policy. Every policy must allow an action, so each added policy can only
          tighten (<a href={`${SPEC}#multiple-policies`}>§ 8.1</a>).
        </li>
      </ul>

      <h3>Source expressions</h3>
      <div className="table-wrap" role="region" aria-label="Source expressions" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Expression</th>
              <th scope="col">Matches</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code className="tok tok--keyword">&apos;none&apos;</code>
              </td>
              <td>Nothing, when it is the only expression. Next to others it has no effect.</td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--keyword">&apos;self&apos;</code>
              </td>
              <td>
                The page&rsquo;s origin, plus the same host over <code>https:</code> or{" "}
                <code>wss:</code>, on the same port or on the default ports. On an{" "}
                <code>http:</code> page also <code>http:</code> and <code>ws:</code> on that host,
                with the same port rule. Not subdomains, never <code>blob:</code>.
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--wildcard">*</code>
              </td>
              <td>
                Any <code>http:</code> or <code>https:</code> URL, and URLs with the page&rsquo;s
                own scheme. Not <code>data:</code> or <code>blob:</code>. The matching algorithm
                does not cover <code>ws:</code> or <code>wss:</code> either, so list{" "}
                <code>wss:</code> or the socket&rsquo;s host if you use WebSockets.
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--scheme">https:</code>{" "}
                <code className="tok tok--scheme">data:</code>
              </td>
              <td>
                Any URL with that scheme. <code>http:</code> also allows <code>https:</code>.{" "}
                <code>ws:</code> also allows <code>wss:</code>, <code>http:</code> and{" "}
                <code>https:</code>.
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--host">cdn.example.net</code>
              </td>
              <td>
                That host on its default port, over the page&rsquo;s scheme or its secure upgrade.
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--host">*.example.net</code>
              </td>
              <td>
                Any subdomain at any depth, but not <code>example.net</code> itself.
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--host">https://cdn.example.net:8443/js/</code>
              </td>
              <td>
                Scheme, host and port, and a path: a prefix when it ends in <code>/</code>, an exact
                file otherwise. After a redirect the path is not checked (§ 7.6).
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--nonce-hash">&apos;nonce-…&apos;</code>
              </td>
              <td>
                <code>&lt;script&gt;</code> and <code>&lt;style&gt;</code> elements whose{" "}
                <code>nonce</code> attribute has that value.
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--nonce-hash">&apos;sha256-…&apos;</code>
              </td>
              <td>
                Inline content with that digest (also <code>sha384</code>, <code>sha512</code>
                ). In CSP 3, also external scripts with a matching <code>integrity</code> attribute.
              </td>
            </tr>
            <tr>
              <td>
                <code className="tok tok--keyword">&apos;unsafe-inline&apos;</code>,{" "}
                <code className="tok tok--keyword">&apos;unsafe-eval&apos;</code>,{" "}
                <code className="tok tok--keyword">&apos;strict-dynamic&apos;</code>, …
              </td>
              <td>
                Keywords that change how inline code, <code>eval</code> and script loading are
                checked. Covered in <SectionRef id="script-src" />.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <Note label="Quotes">
        Keywords, nonces and hashes need single quotes. Unquoted, <code>self</code> is a host name:
        it matches <code>https://self/</code>, not your origin. Hosts and schemes must not be
        quoted.
      </Note>

      <h3>Try the matching rules</h3>
      <p>
        This runs the URL matching algorithm of{" "}
        <a href={`${SPEC}#match-url-to-source-expression`}>§ 6.7.2.8</a> and lists each check.
      </p>
      <SourceMatcher />
    </Section>
  );
}
