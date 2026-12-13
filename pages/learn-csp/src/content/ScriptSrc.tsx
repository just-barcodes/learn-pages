import { Code } from "../components/Code";
import { Note } from "../components/Note";
import { PolicyCode } from "../components/PolicyCode";
import { Section, SectionRef } from "../components/Section";
import { SUBSECTION_ANCHORS } from "../sections";
import { CSP_IS_DEAD, NONCE_HIDING, SPEC } from "./links";
import { RESOURCES, STRICT_SERIALIZED_POLICY } from "../csp/sample";

const CONFIG_HASH = RESOURCES.find((r) => r.id === "config")!.sha256!;

const NODE_NONCE = `import crypto from "node:crypto";

app.use((req, res, next) => {
  // 128 bits from a CSPRNG, new for every response.
  res.locals.nonce = crypto.randomBytes(16).toString("base64");
  res.setHeader(
    "Content-Security-Policy",
    \`script-src 'nonce-\${res.locals.nonce}' 'strict-dynamic'; object-src 'none'; base-uri 'none'\`,
  );
  next();
});`;

const TEMPLATE = `<script nonce="<%= nonce %>" src="/static/app.4f1c.js"></script>
<script nonce="<%= nonce %>">window.__CONFIG__ = { currency: "EUR" };</script>`;

const OPENSSL = `$ printf '%s' 'window.__CONFIG__ = { currency: "EUR" };' \\
    | openssl dgst -sha256 -binary | openssl base64
${CONFIG_HASH}`;

const CHROME_INLINE = `Executing inline script violates the following Content Security Policy directive
'script-src 'self''. Either the 'unsafe-inline' keyword, a hash
('sha256-${CONFIG_HASH}'), or a nonce ('nonce-...') is
required to enable inline execution. The action has been blocked.`;

const DYNAMIC = `// app.js was allowed by its nonce. Scripts it creates are trusted too:
const s = document.createElement("script");
s.src = "https://www.googletagmanager.com/gtag/js?id=G-8XK2QF1J7P";
document.head.append(s);                        // allowed: not parser-inserted

document.write('<script src="/legacy.js"></script>'); // blocked: parser-inserted`;

export function ScriptSrcSection() {
  return (
    <Section id="script-src">
      <p>
        <code>script-src</code> controls which scripts can run, so it decides whether a policy stops
        XSS. The other directives limit what an attacker can do after that.
      </p>

      <h3 id="nonces">Nonces</h3>
      <p>
        The server generates a random value for each response, puts it in the header as{" "}
        <code>&apos;nonce-…&apos;</code>, and adds the same value as a <code>nonce</code> attribute
        to every <code>&lt;script&gt;</code> it means to send. An attacker who injects markup does
        not know this response&rsquo;s nonce.
      </p>
      <Code>{NODE_NONCE}</Code>
      <Code>{TEMPLATE}</Code>
      <ul>
        <li>
          Use a cryptographically secure generator and at least 128 bits. A constant or guessable
          nonce is no protection.
        </li>
        <li>
          Generate it per response. A cached HTML page carries a fixed nonce that an attacker can
          read from their own copy (see <SectionRef id="rollout" />
          ).
        </li>
        <li>
          Nonces work on elements: <code>&lt;script&gt;</code>, <code>&lt;style&gt;</code> and
          stylesheet <code>&lt;link&gt;</code> elements. They cannot cover <code>onclick</code>{" "}
          attributes or <code>javascript:</code> URLs.
        </li>
        <li>
          With a header-delivered policy the browser hides the value: it moves it into the{" "}
          <code>element.nonce</code> property and empties the attribute, so CSS attribute selectors
          cannot leak it (<a href={NONCE_HIDING}>HTML, nonce attributes</a>
          ).
        </li>
      </ul>

      <h3 id="hashes">Hashes</h3>
      <p>
        A hash allows one exact inline script without a per-response value, which suits static and
        cached pages. It is the base64 SHA-256 (or 384, 512) of the UTF-8 text between the tags.
        Every byte counts, including whitespace and line endings.
      </p>
      <Code>{OPENSSL}</Code>
      <p>
        Chrome prints the hash it computed when it blocks an inline script, which is the quickest
        way to get it right. Chromium 159 prints:
      </p>
      <Code>{CHROME_INLINE}</Code>
      <p>
        CSP 3 also lets a hash allow an external script that carries a matching{" "}
        <code>integrity</code> attribute (Chrome 59, Firefox 116, Safari 15.6).
      </p>

      <h3 id={SUBSECTION_ANCHORS.strictDynamic}>&apos;strict-dynamic&apos;</h3>
      <p>
        Real pages load scripts that load other scripts: tag managers, payment widgets, chunked
        bundles. Listing every one is brittle. <code>&apos;strict-dynamic&apos;</code> passes trust
        on: a script allowed by nonce or hash may add scripts with{" "}
        <code>document.createElement(&quot;script&quot;)</code>, and those run without a nonce.
        Scripts created by the HTML parser, including <code>document.write</code>, still need one (
        <a href={`${SPEC}#strict-dynamic-usage`}>§ 8.2</a>).
      </p>
      <Code>{DYNAMIC}</Code>
      <p>
        With <code>&apos;strict-dynamic&apos;</code> in the list, host sources, scheme sources,{" "}
        <code>&apos;self&apos;</code> and <code>&apos;unsafe-inline&apos;</code> are ignored for
        scripts. That makes a backwards-compatible policy possible:
      </p>
      <PolicyCode header="Content-Security-Policy" serializedPolicy={STRICT_SERIALIZED_POLICY} />
      <p>
        A CSP 3 browser uses the nonce and <code>&apos;strict-dynamic&apos;</code>. A CSP 2 browser
        ignores <code>&apos;strict-dynamic&apos;</code> and uses the nonce plus <code>https:</code>.
        A CSP 1 browser falls back to <code>&apos;unsafe-inline&apos;</code> <code>https:</code>,
        which is weak but does not break the page.
      </p>
      <Note label="Caveat">
        If trusted code builds a script URL from attacker-controlled input,{" "}
        <code>&apos;strict-dynamic&apos;</code> lets that script run. Audit uses of{" "}
        <code>createElement(&quot;script&quot;)</code> with dynamic URLs, or prevent them with
        Trusted Types (<SectionRef id="trusted-types" />
        ).
      </Note>

      <h3 id="unsafe-inline">Why &apos;unsafe-inline&apos; fails</h3>
      <p>
        Most XSS is an injected inline script. <code>&apos;unsafe-inline&apos;</code> allows every
        inline script, so a policy with it does not stop the most common attack. Since CSP 2, a
        nonce or hash in the same list switches <code>&apos;unsafe-inline&apos;</code> off, which is
        why it can stay in a policy as a fallback for old browsers.
      </p>

      <h3 id="allowlists">Why host allowlists fail</h3>
      <p>
        An allowlist trusts every file on every listed host. Public CDNs such as jsDelivr serve any
        npm package or GitHub repository, so <code>https://cdn.jsdelivr.net</code> allows the
        attacker&rsquo;s own script (see the second injected row in the playground). Hosts with
        JSONP endpoints let an attacker choose the code returned, and an old version of AngularJS on
        an allowed CDN turns template injection into script execution.
      </p>
      <p>
        Google&rsquo;s 2016 study of about 1.7 million hosts,{" "}
        <a href={CSP_IS_DEAD}>CSP Is Dead, Long Live CSP!</a>, found bypasses in 94.72% of distinct
        policies. 14 of the 15 hosts most often allowlisted for scripts had unsafe endpoints, and
        75.81% of distinct policies used allowlists an attacker could exploit. The paper proposed{" "}
        <code>&apos;strict-dynamic&apos;</code>.
      </p>

      <h3 id="eval">eval and WebAssembly</h3>
      <p>
        <code>eval()</code>, <code>new Function()</code> and <code>setTimeout</code> or{" "}
        <code>setInterval</code> with a string need <code>&apos;unsafe-eval&apos;</code>. Nonces and
        hashes do not help, and the check reads <code>script-src</code>, then{" "}
        <code>default-src</code>, never <code>script-src-elem</code> (
        <a href={`${SPEC}#can-compile-strings`}>§ 4.4</a>). To compile WebAssembly without allowing
        JavaScript <code>eval</code>, use <code>&apos;wasm-unsafe-eval&apos;</code>.
      </p>

      <h3 id="handlers">Event handlers and javascript: URLs</h3>
      <p>
        <code>onclick=&quot;…&quot;</code> attributes are checked against{" "}
        <code>script-src-attr</code>, then <code>script-src</code>, then <code>default-src</code>.
        They cannot carry a nonce. Move them to <code>addEventListener</code>. If you cannot yet,{" "}
        <code>&apos;unsafe-hashes&apos;</code> plus the hash of the exact handler text allows that
        handler only. The spec warns that an allowed handler can then also run as an injected{" "}
        <code>&lt;script&gt;</code> with the same text (
        <a href={`${SPEC}#unsafe-hashes-usage`}>§ 8.3</a>).
      </p>
    </Section>
  );
}
