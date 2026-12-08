const A = window.IackAdapter;
const { show } = A;

const state = {
  current: null,
  history: [],
  changelog: [],
  activeScreen: "overview",
  theme: "dark"
};

const els = {
  root: document.documentElement,
  topbarTitle: document.getElementById("topbar-title"),
  topbarSubtitle: document.getElementById("topbar-subtitle"),
  themeToggle: document.getElementById("theme-toggle"),
  banner: document.getElementById("data-banner"),
  sourceChip: document.getElementById("source-chip"),
  navButtons: () => document.querySelectorAll(".nav-button"),
  screens: () => document.querySelectorAll(".screen"),
  overview: document.getElementById("overview-content"),
  validation: document.getElementById("validation-content"),
  integrity: document.getElementById("integrity-content"),
  reports: document.getElementById("reports-content")
};

/** Escape every value that comes from a data file before it goes into innerHTML. */
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function showEsc(value, suffix = "") {
  return esc(show(value, suffix));
}

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Failed to load ${path}`);
  return response.json();
}

async function loadData() {
  const [current, history, changelog] = await Promise.all([
    loadJson("./assets/data/current-metrics.json?v=7"),
    loadJson("./assets/data/validation-history.json?v=7"),
    loadJson("./assets/data/formula-changelog.json?v=7")
  ]);

  state.current = A.adaptCurrent(current);
  state.history = A.adaptHistory(history);
  state.changelog = A.adaptChangelog(changelog);
}

const STATUS_LABELS = {
  good: "On target",
  watch: "Watch",
  action: "Action needed",
  "not-measured": "Not measured"
};

function pillarBadgeClass(status) {
  return { good: "good", watch: "warning", action: "danger" }[status] ?? "muted";
}

function validationBadgeClass(status) {
  if (status === "Passed") return "good";
  if (status === "Review") return "warning";
  if (status === null) return "muted";
  return "danger";
}

function renderBanner() {
  const kind = state.current.meta.dataKind;
  const source = { sample: "Sample data", assessment: "Assessment data" }[kind] ?? "Source not declared";
  if (els.sourceChip) els.sourceChip.textContent = `Source: ${source}`;

  if (!els.banner) return;
  if (kind === "sample") {
    els.banner.textContent =
      "Sample data: these values come from a fictional example assessment, not from a real system.";
    els.banner.hidden = false;
  } else if (!kind) {
    els.banner.textContent =
      "This data file does not declare where it comes from (meta.dataKind). Treat the values as unverified.";
    els.banner.hidden = false;
  } else {
    els.banner.hidden = true;
  }
}

function setTheme(theme) {
  state.theme = theme;
  els.root.setAttribute("data-theme", theme);
  if (els.themeToggle) {
    els.themeToggle.textContent = theme === "dark" ? "Light mode" : "Dark mode";
  }
}

function bindThemeToggle() {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  setTheme(prefersDark ? "dark" : "light");

  if (els.themeToggle) {
    els.themeToggle.addEventListener("click", () => {
      setTheme(state.theme === "dark" ? "light" : "dark");
    });
  }
}

function setActiveScreen(screenId) {
  state.activeScreen = screenId;

  els.navButtons().forEach((button) => {
    button.classList.toggle("active", button.dataset.screen === screenId);
  });

  els.screens().forEach((screen) => {
    screen.classList.toggle("active", screen.id === `screen-${screenId}`);
  });

  const titles = {
    overview: ["Overview", "Current IACK posture, changes, and next actions."],
    validation: ["Validation Lab", "Latest validation run and recorded history."],
    integrity: ["Integrity", "Integrity score, drift, exceptions, and flagged artifacts."],
    reports: ["Reports", "Executive, technical, and research-facing summaries."]
  };

  els.topbarTitle.textContent = titles[screenId][0];
  els.topbarSubtitle.textContent = titles[screenId][1];
}

function listItems(items, emptyText) {
  if (!items.length) return `<li class="list-item muted">${esc(emptyText)}</li>`;
  return items.map((item) => `<li class="list-item">${esc(item)}</li>`).join("");
}

function renderOverview() {
  const data = state.current.overview;
  const failedChecks = data.findings;

  els.overview.innerHTML = `
    <div class="card-grid">
      <article class="card">
        <div class="eyebrow">Overall IACK Score</div>
        <div class="value kpi-score">${showEsc(data.score)}</div>
        <div class="support">Framework posture score</div>
        <div class="delta">${esc(data.scoreDelta ?? "No previous run to compare")}</div>
      </article>

      <article class="card">
        <div class="eyebrow">Validation Status</div>
        <div class="value">${showEsc(data.status)}</div>
        <div class="support">Outcome recorded in the data file</div>
      </article>

      <article class="card">
        <div class="eyebrow">Confidence</div>
        <div class="value">${showEsc(data.confidence)}</div>
        <div class="support">Scoring confidence</div>
      </article>

      <article class="card">
        <div class="eyebrow">Open Findings</div>
        <div class="value">${showEsc(data.openFindings)}</div>
        <div class="support">Items needing follow-up</div>
      </article>
    </div>

    <div class="card-grid two">
      <article class="card">
        <div class="section-heading">
          <h3>Pillar Scores</h3>
          <p>Current status across the IACK model.</p>
        </div>
        <div class="pillar-list">
          ${data.pillars.length ? data.pillars.map((p) => `
            <div class="pillar-item">
              <div>
                <strong>${esc(p.name)}</strong>
                <span class="badge ${pillarBadgeClass(p.status)}">${esc(STATUS_LABELS[p.status])}</span>
              </div>
              <div style="min-width: 160px;">
                <div>${p.score === null ? "Not measured" : `${esc(p.score)}/100`}</div>
                <div class="progress"><span style="width:${p.score === null ? 0 : Math.max(0, Math.min(100, p.score))}%"></span></div>
              </div>
            </div>
          `).join("") : `<p class="muted">No pillar scores in the data file.</p>`}
        </div>
      </article>

      <article class="card">
        <div class="section-heading">
          <h3>What Changed</h3>
          <p>Changes recorded with this run.</p>
        </div>
        <ul class="list">
          ${listItems(data.changes, "No changes recorded.")}
        </ul>
        <div class="action-row">
          <span class="badge ${validationBadgeClass(data.status)}">${showEsc(data.status)}</span>
          <small class="muted">Last run: ${esc(data.lastRun ?? "unknown")}</small>
        </div>
      </article>
    </div>

    <div class="card-grid two">
      <article class="card">
        <div class="section-heading">
          <h3>Recommended Next Action</h3>
          <p>Taken from the data file.</p>
        </div>
        <p>${esc(data.nextAction ?? "The data file does not include a recommended action.")}</p>
      </article>

      <article class="card">
        <div class="section-heading">
          <h3>Failed Checks</h3>
          <p>Metrics below their threshold in this run.</p>
        </div>
        <ul class="list">
          ${listItems(failedChecks, "No failed checks listed in the data file.")}
        </ul>
      </article>
    </div>
  `;
}

function renderValidation() {
  const data = state.current.validationLab;
  const total = data.testsPassed === null || data.testsFailed === null
    ? null
    : data.testsPassed + data.testsFailed;
  const passFail = total === null ? null : `${data.testsPassed}/${total}`;
  const unit = data.unit ? ` ${data.unit}` : "";

  const historyRows = state.history.slice().reverse().map((item) => {
    const itemTotal = item.testsPassed === null || item.testsFailed === null
      ? null
      : item.testsPassed + item.testsFailed;
    return `
    <tr>
      <td>${esc(item.timestamp ?? "unknown")}</td>
      <td>${esc(item.runId)}</td>
      <td>${showEsc(item.score)}</td>
      <td>${showEsc(item.status)}</td>
      <td>${itemTotal === null ? "Not measured" : `${esc(item.testsPassed)}/${esc(itemTotal)}`}</td>
      <td>${showEsc(item.duration)}</td>
    </tr>`;
  }).join("");

  els.validation.innerHTML = `
    <div class="card-grid">
      <article class="card">
        <div class="eyebrow">Dataset</div>
        <div class="value value-sm">${showEsc(data.activeDataset)}</div>
        <div class="support">Assessment this run was computed from</div>
      </article>

      <article class="card">
        <div class="eyebrow">Run ID</div>
        <div class="value value-sm">${showEsc(data.runId)}</div>
        <div class="support">Tracked execution identifier</div>
      </article>

      <article class="card">
        <div class="eyebrow">Duration</div>
        <div class="value">${showEsc(data.duration)}</div>
        <div class="support">Most recent run time</div>
      </article>

      <article class="card">
        <div class="eyebrow">Pass / Fail</div>
        <div class="value">${showEsc(passFail)}</div>
        <div class="support">Checks passed${esc(unit)}</div>
      </article>
    </div>

    <div class="card-grid two">
      <article class="card">
        <div class="section-heading">
          <h3>Validation Summary</h3>
          <p>Scenario and result of the current run.</p>
        </div>
        <div class="stack">
          <div class="summary-row"><span class="summary-label">Scenario</span><strong>${showEsc(data.scenario)}</strong></div>
          <div class="summary-row"><span class="summary-label">Status</span><span class="badge ${validationBadgeClass(state.current.overview.status)}">${showEsc(state.current.overview.status)}</span></div>
          <div class="summary-row"><span class="summary-label">Tests Passed</span><strong>${showEsc(data.testsPassed)}</strong></div>
          <div class="summary-row"><span class="summary-label">Tests Failed</span><strong>${showEsc(data.testsFailed)}</strong></div>
        </div>
      </article>

      <article class="card">
        <div class="section-heading">
          <h3>Execution Log</h3>
          <p>Output recorded for this run.</p>
        </div>
        <div class="console">${data.logLines.length ? data.logLines.map(esc).join("\n") : "No execution log recorded for this run."}</div>
      </article>
    </div>

    <article class="card">
      <div class="section-heading">
        <h3>Validation History</h3>
        <p>Recorded runs, newest first.</p>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Run ID</th>
              <th>Score</th>
              <th>Status</th>
              <th>Tests</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            ${historyRows || `<tr><td colspan="6" class="muted">No runs recorded.</td></tr>`}
          </tbody>
        </table>
      </div>
    </article>
  `;
}

function issueRow(issue) {
  if (issue.text && !issue.artifact) {
    return `<tr><td colspan="3">${esc(issue.text)}</td></tr>`;
  }
  return `
    <tr>
      <td>${esc(issue.artifact ?? "unknown")}</td>
      <td>${esc(issue.severity ?? "unknown")}</td>
      <td>${esc(issue.status ?? "unknown")}</td>
    </tr>`;
}

function renderIntegrity() {
  const data = state.current.integrity;
  const unmeasured = state.current.notMeasured.filter((name) => name.startsWith("integrity."));

  els.integrity.innerHTML = `
    <div class="card-grid">
      <article class="card">
        <div class="eyebrow">Integrity Score</div>
        <div class="value kpi-score">${showEsc(data.score)}</div>
        <div class="support">Current pillar rating</div>
      </article>

      <article class="card">
        <div class="eyebrow">Drift Events</div>
        <div class="value">${showEsc(data.driftEvents)}</div>
        <div class="support">Recent detected changes</div>
      </article>

      <article class="card">
        <div class="eyebrow">Verified Artifacts</div>
        <div class="value">${showEsc(data.verifiedArtifacts)}</div>
        <div class="support">Artifacts verified in the latest cycle</div>
      </article>

      <article class="card">
        <div class="eyebrow">Exceptions</div>
        <div class="value">${showEsc(data.exceptions)}</div>
        <div class="support">Items requiring review</div>
      </article>
    </div>

    <div class="card-grid two">
      <article class="card">
        <div class="section-heading">
          <h3>Integrity Summary</h3>
          <p>Interpretation recorded with the data.</p>
        </div>
        <p>${esc(data.summary ?? "The data file does not include an integrity summary.")}</p>
      </article>

      <article class="card">
        <div class="section-heading">
          <h3>Not Measured</h3>
          <p>Values the export declares it does not measure.</p>
        </div>
        <ul class="list">
          ${listItems(unmeasured, "The data file does not list unmeasured integrity values.")}
        </ul>
      </article>
    </div>

    <article class="card">
      <div class="section-heading">
        <h3>Artifact Review Queue</h3>
        <p>Items flagged by the integrity analysis.</p>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Artifact</th>
              <th>Severity</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${data.issues.length ? data.issues.map(issueRow).join("") : `<tr><td colspan="3" class="muted">No flagged items in the data file.</td></tr>`}
          </tbody>
        </table>
      </div>
    </article>
  `;
}

function downloadText(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function buildMarkdownReport() {
  const { meta, overview, validationLab, integrity, reports } = state.current;
  const changelogSection = state.changelog.length
    ? state.changelog.map((item) => `- ${item.timestamp ?? "unknown"} | ${item.label} | ${item.change}`).join("\n")
    : "- No formula changes recorded.";
  const note = meta.dataKind === "sample"
    ? "> Sample data: hand-written example values, not measurements of a real system.\n\n"
    : "";

  return `# IACK Cockpit Report

${note}## Overview
- Overall IACK Score: ${show(overview.score)}
- Validation Status: ${show(overview.status)}
- Confidence: ${show(overview.confidence)}
- Open Findings: ${show(overview.openFindings)}
- Last Run: ${show(overview.lastRun)}

## Validation Lab
- Dataset: ${show(validationLab.activeDataset)}
- Scenario: ${show(validationLab.scenario)}
- Run ID: ${show(validationLab.runId)}
- Tests Passed: ${show(validationLab.testsPassed)}
- Tests Failed: ${show(validationLab.testsFailed)}
- Duration: ${show(validationLab.duration)}

## Integrity
- Score: ${show(integrity.score)}
- Drift Events: ${show(integrity.driftEvents)}
- Verified Artifacts: ${show(integrity.verifiedArtifacts)}
- Exceptions: ${show(integrity.exceptions)}

### Integrity Summary
${integrity.summary ?? "Not provided."}

## Formula Changelog
${changelogSection}

## Reports
### Executive Summary
${reports.executiveSummary ?? "Not provided."}

### Technical Summary
${reports.technicalSummary ?? "Not provided."}

### Research Summary
${reports.researchSummary ?? "Not provided."}
`;
}

async function copyFindings(button) {
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(buildMarkdownReport());
    button.textContent = "Copied";
  } catch {
    button.textContent = "Copy failed - use Export Summary";
  }
  setTimeout(() => { button.textContent = original; }, 2500);
}

function renderReports() {
  const data = state.current.reports;

  els.reports.innerHTML = `
    <article class="card" style="margin-bottom:22px;">
      <div class="section-heading">
        <h3>Executive Summary</h3>
        <p>High-level framing for leadership and external stakeholders.</p>
      </div>
      <div class="report-block">${esc(data.executiveSummary ?? "Not provided in the data file.")}</div>
    </article>

    <div class="card-grid two">
      <article class="card">
        <div class="section-heading">
          <h3>Technical Summary</h3>
          <p>Operational notes for engineering and validation work.</p>
        </div>
        <div class="report-block">${esc(data.technicalSummary ?? "Not provided in the data file.")}</div>
      </article>

      <article class="card">
        <div class="section-heading">
          <h3>Research Summary</h3>
          <p>Support for reproducibility and future academic framing.</p>
        </div>
        <div class="report-block">${esc(data.researchSummary ?? "Not provided in the data file.")}</div>
      </article>
    </div>

    <div class="card-grid two">
      <article class="card">
        <div class="section-heading">
          <h3>Formula Changelog</h3>
          <p>Tracked metric updates.</p>
        </div>
        <ul class="list">
          ${state.changelog.length
            ? state.changelog.map((item) => `<li class="list-item"><strong>${esc(item.label)}</strong>: ${esc(item.change)}</li>`).join("")
            : `<li class="list-item muted">No formula changes recorded.</li>`}
        </ul>
      </article>

      <article class="card">
        <div class="section-heading">
          <h3>Export Targets</h3>
          <p>Structured outputs listed in the data file.</p>
        </div>
        <ul class="list">
          ${listItems(data.exports, "No export targets listed.")}
        </ul>
      </article>
    </div>

    <article class="card">
      <div class="section-heading">
        <h3>Report Actions</h3>
        <p>Export current state as markdown.</p>
      </div>
      <div class="action-row">
        <button class="btn btn-primary" id="export-summary">Export Summary</button>
        <button class="btn btn-secondary" id="copy-findings">Copy Findings</button>
      </div>
    </article>
  `;

  document.getElementById("export-summary").addEventListener("click", () => {
    downloadText("iack-cockpit-report.md", buildMarkdownReport(), "text/markdown");
  });
  const copyButton = document.getElementById("copy-findings");
  copyButton.addEventListener("click", () => copyFindings(copyButton));
}

function bindNavigation() {
  els.navButtons().forEach((button) => {
    button.addEventListener("click", () => {
      setActiveScreen(button.dataset.screen);
    });
  });
}

async function init() {
  try {
    bindThemeToggle();
    await loadData();
    bindNavigation();
    renderBanner();
    renderOverview();
    renderValidation();
    renderIntegrity();
    renderReports();
    setActiveScreen("overview");
  } catch (error) {
    document.body.innerHTML = `
      <main style="padding: 40px; color: white; font-family: Segoe UI, sans-serif;">
        <h1>IACK Cockpit</h1>
        <p>Failed to load dashboard data.</p>
        <pre>${esc(error.message)}</pre>
      </main>
    `;
  }
}

init();
