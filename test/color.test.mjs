import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { deltaE2000, rgbToLab, labToHex, prepareCatalog, nearest, dominantColors } from "../site/color.js";

const sharma = [
  [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [[50, 0, 0], [50, -1, 2], 2.3669],
  [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
];

test("deltaE2000 matches the Sharma reference pairs", () => {
  for (const [a, b, want] of sharma) {
    assert.ok(Math.abs(deltaE2000(a, b) - want) < 1e-4, `${a} vs ${b}: ${deltaE2000(a, b)} != ${want}`);
    assert.ok(Math.abs(deltaE2000(b, a) - want) < 1e-4, "symmetric");
  }
});

test("Lab round trips through hex", () => {
  for (const hex of ["#000000", "#FFFFFF", "#E31D42", "#22BFD8", "#FFF0AA"]) {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.equal(labToHex(rgbToLab(rgb)), hex);
  }
});

test("every catalog color is its own nearest thread", () => {
  const threads = prepareCatalog(JSON.parse(readFileSync(new URL("../site/data/dmc.json", import.meta.url))));
  for (const t of threads) {
    const [top] = nearest(t.lab, threads, 1);
    assert.equal(top.dE, 0, t.id);
  }
});

test("dominantColors finds two flat colors", () => {
  const red = rgbToLab([220, 30, 60]), blue = rgbToLab([30, 60, 200]);
  const labs = [...Array(300).fill(red), ...Array(100).fill(blue)];
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = dominantColors(labs, 2, 10, rand);
  assert.equal(out.length, 2);
  assert.ok(Math.abs(out[0].share - 0.75) < 1e-9);
  assert.ok(deltaE2000(out[0].lab, red) < 1e-6);
});
