import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const A = require("../assets/js/adapter.js");
const readJson = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8").replace(/^﻿/, ""));

test("missing values become null, never 0", () => {
  const v = A.adaptCurrent({});
  assert.equal(v.overview.score, null);
  assert.equal(v.overview.openFindings, null);
  assert.equal(v.overview.confidence, null);
  assert.equal(v.validationLab.duration, null);
  assert.equal(v.validationLab.testsPassed, null);
  assert.equal(v.integrity.driftEvents, null);
  assert.deepEqual(v.overview.pillars, []);
});

test("non-numeric strings are not treated as numbers", () => {
  const v = A.adaptCurrent({ overallScore: "81", openFindings: "5" });
  assert.equal(v.overview.score, null);
  assert.equal(v.overview.openFindings, null);
});

test("flat legacy file: sample current-metrics.json", () => {
  const v = A.adaptCurrent(readJson("../assets/data/current-metrics.json"));
  assert.equal(v.meta.dataKind, "sample");
  assert.equal(v.overview.score, 81);
  assert.equal(v.overview.confidence, "91%");
  assert.equal(v.overview.scoreDelta, null);
  assert.deepEqual(v.overview.pillars.map((p) => p.name), ["Integrity", "Authenticity", "Confidentiality"]);
  assert.equal(v.integrity.score, 78);
});

test("nested framework export keeps nulls and notMeasured", () => {
  const v = A.adaptCurrent({
    overview: {
      iackScore: 82, scoreDelta: "+2 pts", validationStatus: "Review", confidence: "medium",
      openFindings: 1, findings: ["K1 Key rotation: score 0.2 is below threshold 0.8"],
      pillars: [
        { name: "Integrity", score: 78, status: "watch" },
        { name: "Key Management", score: null, status: "not-measured" }
      ]
    },
    validationLab: { testsPassed: 3, testsFailed: 1, duration: "00:00:01", logLines: ["[INFO] x"] },
    integrity: { score: 78, driftEvents: null, verifiedArtifacts: null, exceptions: null, issues: ["I1 failed"] },
    notMeasured: ["integrity.driftEvents"]
  });
  assert.equal(v.overview.score, 82);
  assert.equal(v.overview.confidence, "Medium");
  assert.equal(v.overview.pillars[1].score, null);
  assert.equal(v.overview.pillars[1].status, "not-measured");
  assert.equal(v.integrity.driftEvents, null);
  assert.deepEqual(v.integrity.issues, [{ artifact: null, severity: null, status: null, text: "I1 failed" }]);
  assert.deepEqual(v.notMeasured, ["integrity.driftEvents"]);
});

test("pillar status thresholds match the framework exporter", () => {
  assert.equal(A.pillarStatus(85), "good");
  assert.equal(A.pillarStatus(84), "watch");
  assert.equal(A.pillarStatus(70), "watch");
  assert.equal(A.pillarStatus(69), "action");
  assert.equal(A.pillarStatus(null), "not-measured");
});

test("history is sorted oldest first and tolerates both entry shapes", () => {
  const h = A.adaptHistory(readJson("../assets/data/validation-history.json"));
  assert.deepEqual(h.map((e) => e.timestamp), ["2026-06-05T14:21:33.068900Z", "2026-06-12T09:30:00Z"]);
  assert.equal(h[0].score, 81);
  assert.equal(h[0].testsPassed, null);
  assert.equal(h[1].testsPassed, 18);
});

test("changelog accepts both the manual and the pipeline shape", () => {
  const c = A.adaptChangelog([
    { timestamp: "t", metric: "IntegrityScore", change: "baseline" },
    { timestamp: "t2", assessmentId: "a1", summary: "tweak", reason: "r" }
  ]);
  assert.equal(c[0].label, "IntegrityScore");
  assert.equal(c[1].change, "tweak");
});

test("show() prints Not measured for null and undefined only", () => {
  assert.equal(A.show(null), "Not measured");
  assert.equal(A.show(undefined), "Not measured");
  assert.equal(A.show(0), "0");
  assert.equal(A.show(81, "/100"), "81/100");
});
