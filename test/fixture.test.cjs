"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { sanitizeUrl } = require("../src/clean.js");

const fixture = fs.readFileSync(
  path.join(__dirname, "fixtures", "reddit-notification.eml"),
  "utf8"
);

// The HTML escapes & as &amp;; the DOM attribute value seen by the add-on has
// the decoded character, so decode it the same way here.
const hrefs = Array.from(fixture.matchAll(/href="([^"]+)"/g), (match) =>
  match[1].replace(/&amp;/g, "&")
);

test("the manual fixture contains one case per behavior", () => {
  assert.equal(hrefs.length, 5);
});

test("the manual fixture produces the documented default URLs", () => {
  assert.deepEqual(hrefs.map((href) => sanitizeUrl(href) || href), [
    "https://www.reddit.com/r/example/comments/abc123/post_name/?context=3",
    "https://example.com/article?id=123&utm_source=reddit",
    "https://www.reddit.com/settings/notifications?unsubscribe=true&token=abc123",
    "https://www.reddit.com/r/example/",
    "https://example.org/?utm_source=x",
  ]);
});

test("the manual fixture keeps its external query strings in strict mode", () => {
  const strict = { stripAllQuery: true };
  assert.deepEqual(hrefs.map((href) => sanitizeUrl(href, strict) || href), [
    "https://www.reddit.com/r/example/comments/abc123/post_name/",
    "https://example.com/article?id=123&utm_source=reddit",
    "https://www.reddit.com/settings/notifications?unsubscribe=true&token=abc123",
    "https://www.reddit.com/r/example/",
    "https://example.org/?utm_source=x",
  ]);
});
