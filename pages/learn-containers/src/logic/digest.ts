/**
 * A stand-in for SHA-256: 64 hex characters from eight FNV-1a passes with different seeds.
 * Same input, same output, like a real digest, but not the real value. Real digests are
 * SHA-256 over the exact bytes of a blob.
 */
export function fakeDigest(input: string): string {
  let out = "";
  for (let seed = 0; seed < 8; seed++) {
    let h = (0x811c9dc5 ^ (seed * 0x9e3779b9)) >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    out += h.toString(16).padStart(8, "0");
  }
  return `sha256:${out}`;
}

/** The 12 hex characters docker push and docker images show. */
export function shortId(digest: string): string {
  return digest.replace(/^sha256:/, "").slice(0, 12);
}
