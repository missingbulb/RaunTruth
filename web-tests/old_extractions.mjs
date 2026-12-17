// The name a person's file had in an image's subfolder of the extractions folder of before: the first 16 hex of the SHA-256 of
// their lower-cased email, after `x_`. The page reads no such file any more; the tests that seed one, to show it is left alone,
// name it here.
export async function personFile(email) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.toLowerCase()));
  return `x_${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16)}.json`;
}
