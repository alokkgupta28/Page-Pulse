// public/app.js
// Minimal vanilla JS frontend — no framework needed for a single-form tool.

const form = document.getElementById("audit-form");
const input = document.getElementById("url-input");
const submitBtn = document.getElementById("submit-btn");
const loading = document.getElementById("loading");
const errorBox = document.getElementById("error");
const report = document.getElementById("report");

function show(el) {
  el.classList.add("is-visible");
}

function hide(el) {
  el.classList.remove("is-visible");
}

function statusBadge(status) {
  if (status >= 200 && status < 300) return `<span class="badge good">${status}</span>`;
  if (status >= 300 && status < 400) return `<span class="badge warn">${status}</span>`;
  return `<span class="badge bad">${status}</span>`;
}

function timeTone(ms) {
  if (ms < 800) return "tone-good";
  if (ms < 2000) return "tone-warn";
  return "tone-bad";
}

function h1Tone(count) {
  if (count === 1) return "tone-good";
  if (count === 0 || count > 3) return "tone-bad";
  return "tone-warn";
}

function altTone(count) {
  if (count === 0) return "tone-good";
  if (count <= 3) return "tone-warn";
  return "tone-bad";
}

function overallScore(data) {
  let score = 0;
  let issues = 0;

  if (data.httpStatus >= 200 && data.httpStatus < 300) score += 2;
  else issues += 1;

  if (data.responseTimeMs < 800) score += 2;
  else if (data.responseTimeMs < 2000) score += 1;
  else issues += 1;

  if (data.title) score += 1;
  else issues += 1;

  if (data.metaDescription) score += 1;
  else issues += 1;

  if (data.h1Count === 1) score += 1;
  else issues += 1;

  if (data.imagesMissingAlt === 0) score += 1;
  else issues += 1;

  if (issues === 0) return { label: "Healthy", className: "good" };
  if (issues <= 2) return { label: "Needs attention", className: "warn" };
  return { label: "Issues found", className: "bad" };
}

function restartMetricAnimations() {
  report.querySelectorAll(".metric").forEach((el) => {
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
  });
}

function render(data) {
  const score = overallScore(data);
  const scoreEl = document.getElementById("r-score");
  scoreEl.textContent = score.label;
  scoreEl.className = `score-chip ${score.className}`;

  document.getElementById("r-url").textContent = data.url;
  document.getElementById("r-status").innerHTML = statusBadge(data.httpStatus);

  const timeEl = document.getElementById("r-time");
  timeEl.textContent = `${data.responseTimeMs} ms`;
  timeEl.className = `metric-value ${timeTone(data.responseTimeMs)}`;

  document.getElementById("r-title").textContent = data.title || "(none found)";
  document.getElementById("r-title").classList.toggle("tone-bad", !data.title);

  document.getElementById("r-desc").textContent = data.metaDescription || "(none found)";
  document.getElementById("r-desc").classList.toggle("tone-bad", !data.metaDescription);

  const h1El = document.getElementById("r-h1");
  h1El.textContent = data.h1Count;
  h1El.className = `metric-value ${h1Tone(data.h1Count)}`;

  const altEl = document.getElementById("r-alt");
  altEl.textContent = data.imagesMissingAlt;
  altEl.className = `metric-value ${altTone(data.imagesMissingAlt)}`;

  document.getElementById("r-words").textContent = data.wordCount.toLocaleString();

  hide(errorBox);
  restartMetricAnimations();
  show(report);
}

function showError(message) {
  errorBox.textContent = message;
  show(errorBox);
  hide(report);
}

function resetUi() {
  hide(errorBox);
  hide(report);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = input.value.trim();
  if (!url) {
    showError("Please enter a URL.");
    return;
  }

  resetUi();
  show(loading);
  submitBtn.disabled = true;
  submitBtn.textContent = "Auditing…";

  try {
    const res = await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();

    if (!res.ok) {
      showError(data.error || "Something went wrong auditing that URL.");
      return;
    }

    render(data);
  } catch {
    showError("Network error — could not reach the audit server.");
  } finally {
    hide(loading);
    submitBtn.disabled = false;
    submitBtn.textContent = "Audit";
  }
});
