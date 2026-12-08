import assert from "node:assert/strict";

const [origin, publishedPath, hiddenPath] = process.argv.slice(2);
const photoPath = /^\/api\/projects\/[a-f0-9-]{36}\/photos\/[a-f0-9-]{36}$/iu;
assert.ok(
  origin && photoPath.test(publishedPath ?? "") && photoPath.test(hiddenPath ?? "") && publishedPath !== hiddenPath,
  "Usage: node scripts/verify-public-project-photos.mjs <origin> <published-photo-path> <hidden-photo-path>",
);

function get(path, params) {
  const url = new URL(path, origin);
  url.search = new URLSearchParams(params);
  return fetch(url, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(20_000) });
}

for (const w of ["640", "1280"]) {
  const visible = await get(publishedPath, { w });
  assert.equal(visible.status, 200, `Published photo at w=${w}`);
  assert.match(visible.headers.get("content-type") ?? "", /^image\/webp\b/u);
  assert.match(visible.headers.get("cache-control") ?? "", /\bno-store\b/u);
  await visible.body?.cancel();

  const hidden = await get(hiddenPath, { w });
  assert.equal(hidden.status, 404, `Fresh request for hidden photo at w=${w}`);
  assert.match(hidden.headers.get("cache-control") ?? "", /\bno-store\b/u);
}

assert.equal((await get(publishedPath, { w: "800" })).status, 400, "Unsupported photo width");
for (const url of [`${publishedPath}?w=640`, new URL(`${publishedPath}?w=640`, origin).href]) {
  const optimized = await get("/_next/image", { url, w: "640", q: "75" });
  assert.equal(optimized.status, 400, "The optimizer must reject project photos");
  await optimized.body?.cancel();
}
console.log("Public photo route and optimizer checks passed.");

