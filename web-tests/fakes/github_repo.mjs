// The public repo's files, as the page tests' fake of raw.githubusercontent.com: the two files of a study the site does
// not publish, answered on the default branch with no sign-in, and each request kept. A file no test served is not found,
// as a path not in the repo is.
//   githubRepo(ctx).serves(study, {schema, scorer})   the study's model.schema.json (an object, or its text) and scorer.py (text)
//   githubRepo(ctx).outage = true                     GitHub does not answer: every request fails as a server error
//   githubRepo(ctx).hold = (call) => promise          an answer kept back until the promise settles (held.mjs)
//   githubRepo(ctx).calls                             [{study, file}], oldest first, one per request that reached it
const fakes = new WeakMap();
export const githubRepo = (ctx) => fakes.get(ctx);

const RAW = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/studies\/([\w-]+)\/(model\.schema\.json|scorer\.py)(\?|$)/;
const cors = { "access-control-allow-origin": "*" };

export async function fakeGithubRepo(ctx, world, outside) {
  const files = new Map();
  const repo = {
    outage: false, hold: () => null, calls: [],
    serves(study, { schema, scorer }) {
      if (schema !== undefined) files.set(`${study}/model.schema.json`, typeof schema === "string" ? schema : JSON.stringify(schema));
      if (scorer !== undefined) files.set(`${study}/scorer.py`, scorer);
    },
  };
  fakes.set(ctx, repo);
  outside.route(RAW, async (route) => {
    const [, study, file] = route.request().url().match(RAW);
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...cors, "access-control-allow-headers": "*" } });
    repo.calls.push({ study, file });
    await repo.hold({ study, file });
    if (repo.outage) return route.fulfill({ status: 503, headers: cors, body: "unavailable" });
    const body = files.get(`${study}/${file}`);
    if (body === undefined) return route.fulfill({ status: 404, headers: cors, contentType: "text/plain", body: "404: Not Found" });
    return route.fulfill({ status: 200, headers: cors, contentType: file.endsWith(".json") ? "application/json" : "text/plain; charset=utf-8", body });
  });
}
