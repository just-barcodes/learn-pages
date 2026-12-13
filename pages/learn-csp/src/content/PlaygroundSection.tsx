import { Note } from "../components/Note";
import { Playground } from "../components/Playground";
import { Section } from "../components/Section";
import { PAGE_URL } from "../csp/sample";

export function PlaygroundSection() {
  return (
    <Section id="playground" wide>
      <div className="prose">
        <p>
          The sample is the checkout page of a shop at <code>{PAGE_URL}</code>. The server rendered
          it with a fresh nonce. Three elements were injected through a product review that the
          server forgot to escape; they are marked <em>injected</em>. A good policy blocks those
          three. The strict examples also block the legacy <code>onclick</code> handler and the{" "}
          <code>eval</code> call; rewriting those is part of the rollout.
        </p>
        <p>
          Pick an example or edit the policy. Each row shows the effective directive, which
          directive decided, and why. Open a row for the fallback list, the hash of inline code and
          the violation report the browser would send.
        </p>
        <Note label="Simplified">
          The playground follows the CSP 3 algorithms for a single policy. It checks{" "}
          <code>sha256</code> hashes only, assumes no redirects, ignores <code>integrity</code>{" "}
          attributes and Trusted Types, and its report&rsquo;s <code>age</code>,{" "}
          <code>user_agent</code> and line numbers are placeholders.
        </Note>
      </div>
      <Playground />
    </Section>
  );
}
