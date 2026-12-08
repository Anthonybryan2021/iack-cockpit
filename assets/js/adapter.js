/*
 * IACK Cockpit data adapter.
 *
 * Turns whatever the data files contain into one view model. It accepts two shapes:
 *   - flat legacy files (overallScore, pillars as an object, changeSummary, ...)
 *   - the nested framework export (overview / validationLab / integrity / reports)
 *
 * Rule: a value that is missing or not a valid number/string becomes null. The UI
 * shows null as "Not measured". The adapter never invents a value.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.IackAdapter = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PILLAR_ORDER = ["integrity", "authenticity", "confidentiality", "key_management"];
  const PILLAR_NAMES = {
    integrity: "Integrity",
    authenticity: "Authenticity",
    confidentiality: "Confidentiality",
    key_management: "Key Management"
  };
  const NOT_MEASURED = "Not measured";

  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const num = (v) => (isNum(v) ? v : null);
  const str = (v) => (typeof v === "string" && v.trim() !== "" ? v : null);
  const strList = (v) => (Array.isArray(v) ? v.filter((x) => str(x) !== null) : []);

  function pillarKey(name) {
    return String(name).replace(/[-_]/g, " ").trim().split(/\s+/).join("_").toLowerCase();
  }

  function pillarName(key) {
    return PILLAR_NAMES[key] ?? String(key).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function pillarStatus(score) {
    if (score === null) return "not-measured";
    if (score >= 85) return "good";
    if (score >= 70) return "watch";
    return "action";
  }

  function formatConfidence(value) {
    if (isNum(value)) {
      if (value >= 0 && value <= 1) return `${Math.round(value * 100)}%`;
      if (value > 1 && value <= 100) return `${Math.round(value)}%`;
      return null;
    }
    const text = str(value);
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
  }

  function formatDelta(value) {
    if (isNum(value)) return `${value > 0 ? "+" : ""}${value} pts`;
    const text = str(value);
    // The framework exporter writes "n/a" when there is no previous run to compare.
    return text && text.toLowerCase() === "n/a" ? null : text;
  }

  function adaptPillars(raw) {
    const items = [];
    if (Array.isArray(raw)) {
      for (const p of raw) {
        if (!p || typeof p !== "object" || !str(p.name)) continue;
        const score = num(p.score);
        items.push({
          key: pillarKey(p.name),
          name: p.name,
          score,
          status: pillarStatus(score)
        });
      }
    } else if (raw && typeof raw === "object") {
      for (const [name, value] of Object.entries(raw)) {
        const score = num(value);
        items.push({ key: pillarKey(name), name: pillarName(pillarKey(name)), score, status: pillarStatus(score) });
      }
    }
    const rank = (k) => {
      const i = PILLAR_ORDER.indexOf(k);
      return i === -1 ? PILLAR_ORDER.length : i;
    };
    return items.sort((a, b) => rank(a.key) - rank(b.key));
  }

  function adaptIssues(raw) {
    if (!Array.isArray(raw)) return [];
    const issues = [];
    for (const item of raw) {
      if (typeof item === "string" && item.trim() !== "") {
        issues.push({ artifact: null, severity: null, status: null, text: item });
      } else if (item && typeof item === "object") {
        issues.push({
          artifact: str(item.artifact),
          severity: str(item.severity),
          status: str(item.status),
          text: str(item.text)
        });
      }
    }
    return issues;
  }

  function adaptCurrent(raw) {
    const data = raw && typeof raw === "object" ? raw : {};
    const nested = data.overview && typeof data.overview === "object";
    const o = nested ? data.overview : data;
    const v = data.validationLab && typeof data.validationLab === "object" ? data.validationLab : data;
    const i = data.integrity && typeof data.integrity === "object" ? data.integrity : {};
    const r = data.reports && typeof data.reports === "object" ? data.reports : {};
    const meta = data.meta && typeof data.meta === "object" ? data.meta : {};

    const pillars = adaptPillars(o.pillars);
    const integrityPillar = pillars.find((p) => p.key === "integrity");

    return {
      meta: {
        dataKind: str(meta.dataKind) ?? str(data.dataKind),
        schemaVersion: num(meta.schemaVersion) ?? num(data.schemaVersion)
      },
      overview: {
        score: num(o.iackScore) ?? num(o.overallScore) ?? num(o.score),
        scoreDelta: formatDelta(o.scoreDelta),
        status: str(o.validationStatus) ?? str(o.status),
        confidence: formatConfidence(o.confidence),
        openFindings: num(o.openFindings),
        findings: strList(o.findings),
        lastRun: str(o.lastRun) ?? str(o.timestamp),
        nextAction: str(o.nextAction),
        changes: strList(o.changes ?? o.changeSummary),
        pillars
      },
      validationLab: {
        activeDataset: str(v.activeDataset) ?? str(data.assessmentId),
        runId: str(v.runId) ?? str(data.runId),
        scenario: str(v.scenario),
        unit: str(v.unit),
        testsPassed: num(v.testsPassed),
        testsFailed: num(v.testsFailed),
        duration: str(v.duration),
        logLines: strList(v.logLines)
      },
      integrity: {
        score: num(i.score) ?? (integrityPillar ? integrityPillar.score : null),
        driftEvents: num(i.driftEvents),
        verifiedArtifacts: num(i.verifiedArtifacts),
        exceptions: num(i.exceptions),
        summary: str(i.summary),
        issues: adaptIssues(i.issues)
      },
      reports: {
        executiveSummary: str(r.executiveSummary),
        technicalSummary: str(r.technicalSummary),
        researchSummary: str(r.researchSummary),
        exports: strList(r.exports)
      },
      notMeasured: strList(data.notMeasured)
    };
  }

  function timeOf(entry) {
    const t = Date.parse(entry.timestamp ?? "");
    return Number.isNaN(t) ? -Infinity : t;
  }

  /** Oldest first, regardless of the order the file was written in. */
  function adaptHistory(raw) {
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return list
      .filter((e) => e && typeof e === "object")
      .map((e) => ({
        timestamp: str(e.timestamp),
        runId: str(e.runId) ?? str(e.assessmentId) ?? "unknown-run",
        score: num(e.score) ?? num(e.overallScore),
        status: str(e.validationStatus) ?? str(e.status),
        testsPassed: num(e.testsPassed),
        testsFailed: num(e.testsFailed),
        duration: str(e.duration)
      }))
      .sort((a, b) => timeOf(a) - timeOf(b));
  }

  function adaptChangelog(raw) {
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return list
      .filter((e) => e && typeof e === "object")
      .map((e) => ({
        timestamp: str(e.timestamp),
        label: str(e.metric) ?? str(e.assessmentId) ?? "Formula change",
        change: str(e.change) ?? str(e.summary) ?? "No description recorded",
        reason: str(e.reason)
      }));
  }

  /** Display helper: null becomes "Not measured". */
  function show(value, suffix = "") {
    return value === null || value === undefined ? NOT_MEASURED : `${value}${suffix}`;
  }

  return {
    NOT_MEASURED,
    adaptCurrent,
    adaptHistory,
    adaptChangelog,
    formatConfidence,
    pillarStatus,
    show
  };
});
