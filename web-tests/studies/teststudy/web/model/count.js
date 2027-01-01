// TestStudy's count as its page reads the algorithm's answer: the pixels above the threshold, a byte each, and the spot in
// the middle of those of each quarter of the image that has any.

// the grey level the count is above: the algorithm's own, never a setting on the page
export const THRESHOLD = 128;

export function runOf({ count }, bytes, { W, H }) {
  const sum = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < bytes.length; i++) if (bytes[i]) {
    const x = i % W, y = Math.floor(i / W), q = (x >= W / 2 ? 1 : 0) + (y >= H / 2 ? 2 : 0);
    sum[q][0] += x; sum[q][1] += y; sum[q][2]++;
  }
  const spots = sum.filter((s) => s[2]).map((s) => [Math.round(s[0] / s[2]), Math.round(s[1] / s[2])]);
  return { params: { threshold: THRESHOLD }, output: { threshold: THRESHOLD, count, spots } };
}
