// test/audit.test.js
// Tests for the pure parsing logic in lib/audit.js.
// Run with: node --test test/

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAndValidateUrl, parseHtmlReport, isHtmlContentType } from "../lib/audit.js";

// --- parseAndValidateUrl ---

test("parseAndValidateUrl: happy path — valid https URL parses correctly", () => {
  const url = parseAndValidateUrl("https://example.com/page");
  assert.equal(url.hostname, "example.com");
  assert.equal(url.protocol, "https:");
});

test("parseAndValidateUrl: adds https:// when protocol is missing", () => {
  const url = parseAndValidateUrl("example.com");
  assert.equal(url.protocol, "https:");
  assert.equal(url.hostname, "example.com");
});

test("parseAndValidateUrl: failure case — empty string throws", () => {
  assert.throws(() => parseAndValidateUrl(""), /URL is required/);
});

test("parseAndValidateUrl: failure case — malformed URL throws", () => {
  assert.throws(() => parseAndValidateUrl("http://"), /Invalid URL format/);
});

test("parseAndValidateUrl: failure case — non-http(s) scheme is rejected", () => {
  assert.throws(() => parseAndValidateUrl("ftp://example.com"), /Only http and https/);
});

// --- parseHtmlReport ---

test("parseHtmlReport: happy path — extracts all fields from a well-formed page", () => {
  const html = `
    <html>
      <head>
        <title>  Test Page  </title>
        <meta name="description" content="A test description">
      </head>
      <body>
        <h1>Heading One</h1>
        <h1>Heading Two</h1>
        <img src="a.png" alt="has alt text">
        <img src="b.png">
        <img src="c.png" alt="">
        <p>Some words go here for counting purposes in this paragraph.</p>
      </body>
    </html>
  `;
  const report = parseHtmlReport(html);
  assert.equal(report.title, "Test Page");
  assert.equal(report.metaDescription, "A test description");
  assert.equal(report.h1Count, 2);
  assert.equal(report.imagesMissingAlt, 2); // missing attr + empty alt
  assert.ok(report.wordCount > 0);
});

test("parseHtmlReport: failure case — missing title and meta description default to null", () => {
  const html = `<html><body><p>No head metadata here.</p></body></html>`;
  const report = parseHtmlReport(html);
  assert.equal(report.title, null);
  assert.equal(report.metaDescription, null);
  assert.equal(report.h1Count, 0);
});

test("parseHtmlReport: failure case — non-string input throws instead of crashing silently", () => {
  assert.throws(() => parseHtmlReport(null), /must be a string/);
  assert.throws(() => parseHtmlReport(undefined), /must be a string/);
});

test("parseHtmlReport: empty HTML string returns zeroed-out report, not a crash", () => {
  const report = parseHtmlReport("");
  assert.equal(report.title, null);
  assert.equal(report.h1Count, 0);
  assert.equal(report.imagesMissingAlt, 0);
  assert.equal(report.wordCount, 0);
});

// --- isHtmlContentType ---

test("isHtmlContentType: recognizes text/html with charset", () => {
  assert.equal(isHtmlContentType("text/html; charset=utf-8"), true);
});

test("isHtmlContentType: rejects application/json", () => {
  assert.equal(isHtmlContentType("application/json"), false);
});

test("isHtmlContentType: rejects null/undefined content-type", () => {
  assert.equal(isHtmlContentType(null), false);
  assert.equal(isHtmlContentType(undefined), false);
});
