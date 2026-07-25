// lib/audit.js
// Pure parsing logic separated from HTTP/network concerns so it can be unit tested
// without making real network calls.

import * as cheerio from "cheerio";

/**
 * Validates that a string is a well-formed http(s) URL.
 * @param {string} rawUrl
 * @returns {URL}
 * @throws {Error} if the URL is missing, malformed, or not http/https
 */
export function parseAndValidateUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.trim() === "") {
    throw new Error("URL is required");
  }

  let candidate = rawUrl.trim();
  const hasKnownProtocol = /^https?:\/\//i.test(candidate);
  const hasOtherProtocol = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate) && !hasKnownProtocol;

  if (hasOtherProtocol) {
    throw new Error("Only http and https URLs are supported");
  }

  // Be forgiving: if someone forgets the protocol, assume https
  if (!hasKnownProtocol) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Invalid URL format");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported");
  }

  return parsed;
}

/**
 * Parses raw HTML and returns the audit metrics.
 * This function is intentionally network-free so it is fast and deterministic to test.
 * @param {string} html
 * @returns {{title: string|null, metaDescription: string|null, h1Count: number, imagesMissingAlt: number, wordCount: number}}
 */
export function parseHtmlReport(html) {
  if (typeof html !== "string") {
    throw new Error("HTML content must be a string");
  }

  const $ = cheerio.load(html);

  const title = $("title").first().text().trim() || null;

  const metaDescription =
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[property="og:description"]').attr("content")?.trim() ||
    null;

  const h1Count = $("h1").length;

  let imagesMissingAlt = 0;
  $("img").each((_, el) => {
    const alt = $(el).attr("alt");
    // Missing alt attribute OR alt is present but empty/whitespace-only counts as missing
    if (alt === undefined || alt.trim() === "") {
      imagesMissingAlt++;
    }
  });

  // Approximate word count: strip script/style tags, take visible text, split on whitespace
  $("script, style, noscript").remove();
  const bodyText = $("body").text() || $.root().text();
  const words = bodyText
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((w) => w.length > 0);
  const wordCount = words.length;

  return {
    title,
    metaDescription,
    h1Count,
    imagesMissingAlt,
    wordCount,
  };
}

/**
 * Decides whether a Content-Type header represents an HTML document we can audit.
 * @param {string|null|undefined} contentType
 * @returns {boolean}
 */
export function isHtmlContentType(contentType) {
  if (!contentType) return false;
  return contentType.toLowerCase().includes("text/html");
}
