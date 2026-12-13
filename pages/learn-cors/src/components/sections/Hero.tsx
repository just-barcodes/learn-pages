export function Hero() {
  return (
    <section id="what" className="section">
      <h1 className="h1">Cross-Origin Resource Sharing (CORS)</h1>
      <p className="meta">
        Audience: Web developers who know HTTP and have hit a CORS error they want to understand. Covers CORS as defined
        in the <a href="https://fetch.spec.whatwg.org/#http-cors-protocol">Fetch Living Standard</a>.
      </p>
      <p className="lead-lg">
        CORS is <b>a browser feature</b>. It is the rulebook a browser follows before it{' '}
        <b>hands one website the response from a different</b> website. It is <strong>not</strong> a firewall, not
        authentication, and not something your server enforces on its own. It is a conversation, conducted in HTTP
        headers, that the browser has with your backend.
      </p>
      <pre className="code" aria-label="Example CORS console error">
        <span className="c-error">
          ✗ Access to fetch at <span className="c-fg">'https://api.example.com/data'</span> from origin
        </span>
        {'\n'}
        <span className="c-error">
          {'  '}
          <span className="c-fg">'https://app.example.com'</span> has been blocked by CORS policy:
        </span>
        {'\n'}
        <span className="c-error">
          {'  '}No <span className="c-attr">'Access-Control-Allow-Origin'</span> header is present on the
        </span>
        {'\n'}
        <span className="c-error">{'  '}requested resource.</span>
      </pre>
      <p className="note">
        If that message brought you here: the request <em>reached</em> the server, and the server answered. The browser
        simply refused to let your JavaScript read the answer. (If a preflight fails instead, the real request is never
        sent; section 05 covers that.) Below is exactly why, and exactly what to change.
      </p>
      <p className="aside">
        Not covered here. <a href="https://wicg.github.io/private-network-access/">Private Network Access</a> and its
        successor, <a href="https://wicg.github.io/local-network-access/">Local Network Access</a>, restrict requests
        from public sites to local networks. The{' '}
        <a href="https://fetch.spec.whatwg.org/#cross-origin-resource-policy-header">CORP</a> header lets a resource
        refuse cross-origin embedding, and the{' '}
        <a href="https://html.spec.whatwg.org/multipage/browsers.html#coep">COEP</a> and{' '}
        <a href="https://html.spec.whatwg.org/multipage/browsers.html#cross-origin-opener-policies">COOP</a> headers
        isolate a page from other origins. The{' '}
        <a href="https://fetch.spec.whatwg.org/#concept-request-mode">no-cors request mode</a> returns opaque responses.
        WebSocket handshakes are not covered by CORS: the server checks the Origin header itself (
        <a href="https://www.rfc-editor.org/rfc/rfc6455#section-10.2">RFC 6455, section 10.2</a>).
      </p>
    </section>
  )
}
