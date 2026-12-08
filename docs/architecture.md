# IACK Cockpit Architecture

## Purpose
The IACK Cockpit provides a validation-first dashboard for the IACK framework.

## Current Architecture
Python metrics scripts generate JSON artifacts.
PowerShell scripts sync those artifacts into the cockpit data directory.
The static cockpit reads JSON files and renders the interface in-browser.
GitHub Pages publishes the application as a static site.

## Data Flow
1. Python generates `outputs/metrics-output.json`.
2. PowerShell syncs the latest output into `assets/data/current-metrics.json`.
3. Validation run snapshots are stored in `assets/data/validation-history.json`.
4. Formula updates are stored in `assets/data/formula-changelog.json`.
5. The cockpit loads all three files and renders operational views.

## Current UI Scope
- Overview
- Validation Lab
- Integrity
- Reports

## Data Contract (schemaVersion 1)
The cockpit reads data through `assets/js/adapter.js`, which accepts the flat legacy files and the nested
framework export (`overview`, `validationLab`, `integrity`, `reports`, `notMeasured`).

- A value that is missing or not a valid number/string is `null`, and the UI shows it as "Not measured". It is never replaced by `0` or a default text.
- `meta.dataKind` declares provenance: `sample` (computed from a fictional example assessment; the UI shows a banner), `assessment` (computed from an assessment input) or absent (the UI warns that the source is not declared).
- `notMeasured` lists the fields an exporter does not measure (for example `integrity.driftEvents`).
- Validation history is sorted by timestamp in the UI, so the order of entries in the file does not decide which run is the latest.
- All values are HTML-escaped before rendering.

- The bundled sample (`assets/data/assessment-input.json`, `dataKind: "sample"`) is scored by the IACK framework exporter, not written by hand. A test checks that it follows the framework's rules (run state, pillar bands, confidence levels), so the cockpit never shows a combination IACK cannot produce.

Run the adapter tests with `node --test tests/adapter.test.mjs`.

### Regenerating the sample

From an `iack-framework` checkout (version 0.3.2 or later), with a clean `assets/data/` so no unrelated previous run is used for the score delta:

```sh
python scripts/generate-metrics.py <path-to-cockpit>/assets/data/assessment-input.json
```

Copy its `outputs/metrics-output.json` to this repository's `outputs/metrics-output.json` and `assets/data/current-metrics.json`, and update `assets/data/validation-history.json` with the run.

The legacy `scripts/generate-metrics.py` in this repository only passes through declared values. It refuses a framework assessment and points to the framework exporter instead.

## Planned Evolution
- GitHub Actions validation pipeline
- Real-time metric export automation
- Trend visualizations
- Stronger evidence traceability
- Research-oriented reporting outputs

## Boundaries
- The IACK framework owns metric generation, validation logic, report writing, and the production of source JSON artifacts.
- The IACK Cockpit owns static rendering, dashboard presentation, and read-only consumption of published JSON artifacts.
- The cockpit does not calculate authoritative metrics; it displays artifacts produced by the framework.
- PowerShell sync scripts and future GitHub Actions automation are transport layers between framework outputs and cockpit inputs, not alternate sources of truth.

## Invariants
- `outputs/metrics-output.json` is the framework-produced source artifact for current metric export.
- `assets/data/current-metrics.json` is the cockpit-ready synchronized copy used by the UI.
- `assets/data/validation-history.json` is the append-only validation evidence record for cockpit history views.
- `assets/data/formula-changelog.json` is the traceability record for metric formula changes.
- Cockpit views must map to versioned JSON artifacts, not handwritten dashboard values.
- Any change to artifact structure must be reflected in both the framework export path and cockpit documentation before release.
- GitHub Pages publishes only the static cockpit surface; it is not the metric computation environment.
