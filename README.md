# Page Pulse

A small web tool that audits any URL and returns a JSON report covering HTTP status, response time, title, meta description, H1 count, images missing alt text, and approximate word count.

**Built for Digital Heroes Training Task.**

## Live Demo

- Live URL: https://page-pulse-xi-blush.vercel.app/
- GitHub repo: https://github.com/alokkgupta28/Page-Pulse

## Setup

```bash
git clone <your-repo-url>
cd page-pulse
npm install
npm start        # runs on http://localhost:3000
```

Run tests:

```bash
npm test
```

No environment variables or API keys are required. `PORT` is optional (defaults to 3000, and is set automatically by most hosts).

## API Contract

### `POST /api/audit`

**Request body**

```json
{ "url": "example.com" }
```

The `url` field is required. If the protocol is omitted, `https://` is assumed.

**Success response — `200 OK`**

```json
{
  "url": "https://example.com/",
  "httpStatus": 200,
  "responseTimeMs": 108,
  "title": "Example Domain",
  "metaDescription": null,
  "h1Count": 1,
  "imagesMissingAlt": 0,
  "wordCount": 17
}
```

**Error responses**

| Status | Cause | Example body |
|---|---|---|
| 400 | Missing/malformed URL, or non-http(s) scheme | `{ "error": "Invalid URL format" }` |
| 422 | Response was not HTML, or body too large | `{ "error": "Response was not HTML (content-type: application/json)" }` |
| 502 | Network failure — DNS, connection refused, etc. | `{ "error": "Could not reach the URL: fetch failed" }` |
| 504 | Request exceeded the 8-second timeout | `{ "error": "Request timed out while fetching the URL" }` |
| 500 | HTML fetched but failed to parse | `{ "error": "Failed to parse page: ..." }` |

The endpoint never throws an uncaught exception — every failure path returns a structured JSON error with an appropriate status code instead of crashing the process.

### `GET /api/health`

Returns `{ "ok": true }`. Used for uptime checks on free-tier hosts that spin down idle instances.

## Design Decisions

**1. Separated pure parsing logic from network/HTTP code (`lib/audit.js` vs `server.js`).**
The functions that validate URLs and parse HTML (`parseAndValidateUrl`, `parseHtmlReport`, `isHtmlContentType`) take plain strings in and return plain objects out — no `fetch`, no `req`/`res`. This means the test suite runs in milliseconds with zero network calls and zero flakiness, and the logic is trivially reusable if this ever became a CLI tool or a queue worker instead of a web server.

**2. Distinguished "the target site returned an error" from "we failed to reach the target site."**
A 404 or 500 from the *audited* page is a valid, informative report (status 200 from Page Pulse's own API, with `httpStatus: 404` inside the JSON). A DNS failure or connection refusal is a *Page Pulse* failure and returns a 502. Collapsing these two cases would make the tool useless for its actual purpose — auditing broken pages is the whole point.

**3. Capped response body size and enforced a hard timeout instead of trusting arbitrary URLs.**
Since the tool accepts any user-supplied URL, it can be pointed at multi-gigabyte files, infinite redirect loops, or slow-drip servers. An 8-second `AbortController` timeout and a 3MB streamed-read cap protect the server from being tied up or running out of memory on a single malicious or malformed request, while staying generous enough for any normal webpage.

## What I'd Change With Another Day

See the Loom demo for the walkthrough — in short, I'd add a small in-memory (or Redis) cache keyed by URL with a short TTL, since repeated audits of the same page currently re-fetch and re-parse from scratch every time, which is wasteful for a tool people will likely re-run on the same few URLs while iterating on their own site.

## AI Tool Usage

I used an AI assistant to scaffold the initial Express route structure and to help write the Cheerio parsing snippet for images-missing-alt detection, then rewrote the error-handling paths, timeout/size-cap logic, and all tests myself to match the specific failure modes I wanted covered; the three design-decision write-ups above reflect my own reasoning about trade-offs, not AI-generated text.
