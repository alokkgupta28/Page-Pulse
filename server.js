// server.js
// Page Pulse backend — a single-endpoint URL auditor.
// Design decisions are explained in README.md.

import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { parseAndValidateUrl, parseHtmlReport, isHtmlContentType } from "./lib/audit.js";

const app = express();
const PORT = process.env.PORT || 3000;
const FETCH_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 3 * 1024 * 1024; // 3MB cap so a huge page can't hang the process

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

/**
 * Fetches a URL with a timeout and a byte-size cap, returning status, timing,
 * content-type, and raw text. Never throws for HTTP-level failures (4xx/5xx) —
 * those are valid reports. Throws only for network-level failures (timeout, DNS, etc).
 */
async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const start = Date.now();

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "PagePulse/1.0 (+https://digitalheroesco.com)",
      },
    });

    const responseTimeMs = Date.now() - start;
    const contentType = response.headers.get("content-type") || "";

    // Read body with a size cap to avoid loading enormous responses into memory
    const reader = response.body?.getReader?.();
    let text = "";
    if (reader) {
      let received = 0;
      const chunks = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.length;
        if (received > MAX_BODY_BYTES) {
          controller.abort();
          throw Object.assign(new Error("Response body too large"), { code: "TOO_LARGE" });
        }
        chunks.push(value);
      }
      text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf-8");
    } else {
      text = await response.text();
    }

    return {
      status: response.status,
      responseTimeMs,
      contentType,
      body: text,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

app.post("/api/audit", async (req, res) => {
  const rawUrl = req.body?.url;

  let parsedUrl;
  try {
    parsedUrl = parseAndValidateUrl(rawUrl);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  let fetchResult;
  try {
    fetchResult = await fetchWithTimeout(parsedUrl.toString());
  } catch (err) {
    if (err.name === "AbortError") {
      return res.status(504).json({ error: "Request timed out while fetching the URL" });
    }
    if (err.code === "TOO_LARGE") {
      return res.status(422).json({ error: "Page response was too large to audit" });
    }
    return res.status(502).json({ error: `Could not reach the URL: ${err.message}` });
  }

  const { status, responseTimeMs, contentType, body } = fetchResult;

  if (!isHtmlContentType(contentType)) {
    return res.status(422).json({
      error: `Response was not HTML (content-type: ${contentType || "unknown"})`,
      httpStatus: status,
      responseTimeMs,
    });
  }

  try {
    const report = parseHtmlReport(body);
    return res.status(200).json({
      url: parsedUrl.toString(),
      httpStatus: status,
      responseTimeMs,
      ...report,
    });
  } catch (err) {
    return res.status(500).json({ error: `Failed to parse page: ${err.message}` });
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Page Pulse listening on port ${PORT}`);
});
