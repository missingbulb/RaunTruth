// Vessel models drawn by the tests themselves: each case builds the smallest model holding what it reads, and a case that
// needs a large one generates it here when it runs, so no model is stored.

// a model file of the study's format around nodes [id, x, y, z?, r?] and edges {id, a, b, ...}; x and y in µm, the field
// size_px across at um_per_px
export function vesselModel({ nodes, edges, size = [100, 100], slices = 4, um_per_px = 1, ...rest }) {
  return {
    format: 'vessel-model/2', source: 'acme.tif', slices, size_px: size, um_per_px, z_step_um: null, ...rest,
    nodes: nodes.map(([id, x, y, z = 0, r = 2]) => ({ id, x, y, z, r })),
    edges: edges.map(({ vessel, via = [], state = 'vessel', confidence = 0.9, ...e }) => ({ vessel: vessel ?? e.id, state, confidence, via, ...e })),
  };
}

// a vessel network for the tests that need a stack's worth of vessels, drawn from seed alone, so every run draws the
// same one: trees of branching vessels set over a field across px square at um_per_px, each edge curving through vias
// that climb several of the slices, radii narrowing at each branch, a few doubts and a few loops closed between
// junctions; at its default about the size the extraction draws on one of the owner's stacks
export function network({ across = 1200, slices = 12, seed = 1, um_per_px = 0.55 } = {}) {
  let s = seed >>> 0;
  const rand = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const between = (lo, hi) => lo + (hi - lo) * rand(), round = (v) => Math.round(v * 100) / 100;
  const W = across * um_per_px, margin = W / 60, top = slices - 1;
  const inField = (v) => Math.min(W - margin, Math.max(margin, v)), inStack = (z) => Math.min(top, Math.max(0, z));
  const area = (across / 1200) ** 2, trees = Math.max(1, Math.round(34 * area)), junctions = Math.round(89 * area);
  const nodes = [], edges = [], at = new Map();
  const node = (x, y, z, r) => { const n = [nodes.length + 1, round(inField(x)), round(inField(y)), round(inStack(z)), round(r)]; nodes.push(n); at.set(n[0], n); return n[0]; };
  // an edge from a to b curving off the straight line through more vias the longer it runs, its z and r running between the ends'
  const edge = (a, b, vessel) => {
    const [, ax, ay, az, ar] = at.get(a), [, bx, by, bz, br] = at.get(b);
    const len = Math.hypot(bx - ax, by - ay) || 1, k = Math.floor(len / between(8, 30)), bend = between(-0.15, 0.15);
    const via = Array.from({ length: k }, (_, i) => {
      const f = (i + 1) / (k + 1), off = bend * len * Math.sin(Math.PI * f);
      return { x: round(inField(ax + (bx - ax) * f - (by - ay) / len * off)), y: round(inField(ay + (by - ay) * f + (bx - ax) / len * off)),
        z: round(inStack(az + (bz - az) * f + between(-0.6, 0.6))), r: round(Math.max(0.55, ar + (br - ar) * f + between(-0.2, 0.2))) };
    });
    const faint = rand() < 0.07;
    edges.push({ id: edges.length + 1, a, b, vessel, ...(faint && { doubt: true }), confidence: round(faint ? between(0.45, 0.7) : between(0.8, 1)), via });
  };
  let vessels = 0;
  // a tip grown on from node `from` heading `dir`
  const grow = (from, dir, r, vessel) => {
    const [, x, y, z] = at.get(from), len = between(25, 60);
    const to = node(x + Math.cos(dir) * len, y + Math.sin(dir) * len, z + between(-4, 4), r);
    edge(from, to, vessel);
    return { id: to, dir, r, vessel };
  };
  // the junctions shared out among the trees, each tree a root edge whose tips branch in two until its share is spent
  const shares = Array(trees).fill(0);
  for (let j = 0; j < junctions; j++) shares[Math.floor(rand() ** 1.5 * trees)]++;
  const grown = [];
  for (const share of shares) {
    const r = between(2.2, 3.9), dir = between(0, 2 * Math.PI);
    const first = nodes.length + 1;
    const root = node(between(margin, W - margin), between(margin, W - margin), between(0, top), r);
    const tips = [grow(root, dir, r * 0.95, ++vessels)];
    for (let j = 0; j < share; j++) {
      const t = tips.splice(Math.floor(rand() * tips.length), 1)[0], turn = between(0.4, 1.0), r2 = Math.max(0.55, t.r * 0.8);
      at.get(t.id)[4] = round(t.r);
      tips.push(grow(t.id, t.dir + turn * (rand() < 0.5 ? 1 : -1) * 0.4, t.r * 0.92, t.vessel), grow(t.id, t.dir - turn, r2, ++vessels));
    }
    grown.push(Array.from({ length: nodes.length + 1 - first }, (_, i) => first + i));
  }
  // a few loops: a junction of a large tree joined to the nearest junction of it that it does not already meet
  const degree = new Map();
  for (const e of edges) for (const n of [e.a, e.b]) degree.set(n, (degree.get(n) || 0) + 1);
  const joined = new Set(edges.flatMap((e) => [`${e.a}-${e.b}`, `${e.b}-${e.a}`]));
  for (const tree of grown.filter((t) => t.length > 12).slice(0, 3)) {
    const own = tree.filter((n) => degree.get(n) === 3), from = own[Math.floor(rand() * own.length)], [, x, y] = at.get(from);
    const near = own.filter((n) => n !== from && !joined.has(`${from}-${n}`))
      .map((n) => [n, Math.hypot(at.get(n)[1] - x, at.get(n)[2] - y)]).sort((p, q) => p[1] - q[1])[0];
    if (near) edge(from, near[0], ++vessels);
  }
  return vesselModel({ nodes, edges, size: [across, across], slices, um_per_px, z_step_um: 1 });
}
