import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import { fetchDeployedPreviews } from "./deployed.ts";

const PREVIEW = {
  prNumber: 3,
  prUrl: "https://github.com/o/r/pull/3",
  headSha: "0123456789abcdef0123456789abcdef01234567",
  slug: "learn-a",
  target: "learn-a",
  title: "A",
  kind: "new",
  status: "ok",
};
const FAST = { attempts: 2, retryDelayMs: 1 };

/** A local site that answers with the given responses in turn and records the requested paths. */
async function serveResponses(t: TestContext, responses: { status: number; body: string }[]) {
  const paths: string[] = [];
  const server = createServer((request, response) => {
    const { status, body } = responses[Math.min(paths.length, responses.length - 1)];
    paths.push(request.url ?? "");
    response.writeHead(status).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  return { url: `http://127.0.0.1:${address.port}`, paths };
}

test("reads the deployed previews from drafts/previews.json, past any cache", async (t) => {
  const site = await serveResponses(t, [{ status: 200, body: JSON.stringify([PREVIEW]) }]);
  assert.deepEqual(await fetchDeployedPreviews(site.url, FAST), [PREVIEW]);
  assert.match(site.paths[0], /^\/drafts\/previews\.json\?t=\d+$/);
});

test("no previews.json yet means no previews", async (t) => {
  const site = await serveResponses(t, [{ status: 404, body: "" }]);
  assert.deepEqual(await fetchDeployedPreviews(site.url, FAST), []);
});

test("retries a failed read", async (t) => {
  const site = await serveResponses(t, [
    { status: 503, body: "" },
    { status: 200, body: JSON.stringify([PREVIEW]) },
  ]);
  assert.deepEqual(await fetchDeployedPreviews(site.url, FAST), [PREVIEW]);
  assert.equal(site.paths.length, 2);
});

test("throws when every attempt fails, instead of returning no previews", async (t) => {
  const site = await serveResponses(t, [{ status: 500, body: "" }]);
  await assert.rejects(fetchDeployedPreviews(site.url, FAST), /HTTP 500/);
  assert.equal(site.paths.length, FAST.attempts);
});

test("throws on a body that is not JSON", async (t) => {
  const site = await serveResponses(t, [{ status: 200, body: "<html>" }]);
  await assert.rejects(fetchDeployedPreviews(site.url, FAST), SyntaxError);
});

test("throws on a record that does not validate", async (t) => {
  const site = await serveResponses(t, [{ status: 200, body: JSON.stringify([{ ...PREVIEW, target: "../x" }]) }]);
  await assert.rejects(fetchDeployedPreviews(site.url, FAST), /not a valid preview/);
});
