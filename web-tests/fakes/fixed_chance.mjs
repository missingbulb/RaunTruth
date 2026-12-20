// The browser's randomness, as the page draws it (req/checks/fixed-chance): web/base/random.js served seeded with one
// fixed value, so each page of a test draws the same values in the same order, and a test never takes another path by
// chance. The explorer's walks choose their own seeds; this fixes only the page they walk.

export const SEED = 20261220;

// mulberry32, a small generator whose whole state is one 32-bit number
const SEEDED = `let s = ${SEED} >>> 0;
export const random = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hex = (n) => Array.from({ length: n }, () => Math.floor(random() * 16).toString(16)).join("");
export const randomId = () => \`\${hex(8)}-\${hex(4)}-4\${hex(3)}-\${(8 + Math.floor(random() * 4)).toString(16)}\${hex(3)}-\${hex(12)}\`;
`;

export function fakeFixedChance(ctx, world, outside) {
  outside.route("**/web/base/random.js*", (route) => route.fulfill({ contentType: "text/javascript", body: SEEDED }));
}
