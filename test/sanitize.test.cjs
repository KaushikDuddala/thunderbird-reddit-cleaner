"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  sanitizeUrl,
  isTrackingParam,
  filterQuery,
  queryParam,
  cleanAnchor,
  cleanAll,
  CLEANED_ATTR,
  ORIGINAL_ATTR,
} = require("../src/clean.js");

function makeAnchor(href, title) {
  const attributes = new Map();
  if (href !== undefined) {
    attributes.set("href", href);
  }
  if (title !== undefined) {
    attributes.set("title", title);
  }
  return {
    attributes,
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    hasAttribute(name) {
      return attributes.has(name);
    },
  };
}

// Real Reddit notification link. Expected result matches Leon's sanitizer test
// for click.redditmail.com.
const REDDIT_MAIL =
  "https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fr%2FCompressOrDie" +
  "%2Fcomments%2F11u2vso%2Frcompressordie_lounge%2Fjl9fp68%2F%3F$deep_link=true" +
  "%26correlation_id=5329d6c9-34a4-4a44-9cea-76317f68123f%26ref=email_comment_reply" +
  "%26ref_campaign=email_comment_reply%26ref_source=email/3/" +
  "010001884768a910-4b97a265-36d8-461f-9d79-fc2b535e5217-000000/" +
  "sa_uFF6uMCdJu1cTLCaOI8Ng6wQBjfPtc5hMCnOrx4Q=301";

const STRICT = { stripAllQuery: true };

test("unwraps a Reddit newsletter click link to the clean destination", () => {
  assert.equal(
    sanitizeUrl(REDDIT_MAIL),
    "https://www.reddit.com/r/CompressOrDie/comments/11u2vso/rcompressordie_lounge/jl9fp68/"
  );
});

test("unwraps a non-Reddit destination without touching its query", () => {
  const link =
    "https://click.redditmail.com/CL0/https:%2F%2Fexample.com%2Farticle%3Fid%3D123" +
    "%26utm_source%3Dreddit/3/abc/sig";
  assert.equal(
    sanitizeUrl(link),
    "https://example.com/article?id=123&utm_source=reddit"
  );
  assert.equal(
    sanitizeUrl(link, STRICT),
    "https://example.com/article?id=123&utm_source=reddit"
  );
});

test("does not drop auth tokens from an unsubscribe link", () => {
  const link =
    "https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fsettings%2Fnotifications" +
    "%3Funsubscribe%3Dtrue%26token%3Dabc123/3/abc/sig";
  assert.equal(
    sanitizeUrl(link),
    "https://www.reddit.com/settings/notifications?unsubscribe=true&token=abc123"
  );
});

test("unwraps out.reddit.com and leaves a non-Reddit query alone", () => {
  const link =
    "https://out.reddit.com/t3_abc?url=https%3A%2F%2Fexample.com%2Fpost%3Futm_medium%3Demail&token=xyz";
  assert.equal(sanitizeUrl(link), "https://example.com/post?utm_medium=email");
});

test("strips tracking parameters from plain reddit.com links", () => {
  assert.equal(
    sanitizeUrl("https://www.reddit.com/r/foo/?utm_source=share&utm_medium=email"),
    "https://www.reddit.com/r/foo/"
  );
});

test("leaves an already clean reddit link untouched", () => {
  assert.equal(sanitizeUrl("https://www.reddit.com/r/foo/"), null);
});

test("does not modify unrelated external links", () => {
  assert.equal(sanitizeUrl("https://example.com/?utm_source=x"), null);
});

test("ignores malformed and non-http links", () => {
  assert.equal(sanitizeUrl("not a url"), null);
  assert.equal(sanitizeUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeUrl("mailto:someone@example.com"), null);
  assert.equal(sanitizeUrl(""), null);
  assert.equal(sanitizeUrl(null), null);
});

test("matches the tracking host case-insensitively", () => {
  assert.equal(
    sanitizeUrl("https://CLICK.REDDITMAIL.COM/CL0/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo/1/2/3"),
    "https://www.reddit.com/r/foo"
  );
});

test("handles other click prefixes and a missing prefix", () => {
  assert.equal(
    sanitizeUrl("https://click.redditmail.com/CL1/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo/1/2/3"),
    "https://www.reddit.com/r/foo"
  );
  assert.equal(
    sanitizeUrl("https://click.redditmail.com/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo/1/2/3"),
    "https://www.reddit.com/r/foo"
  );
});

test("recognises tracking parameters case-insensitively", () => {
  assert.equal(isTrackingParam("utm_source"), true);
  assert.equal(isTrackingParam("UTM_Medium"), true);
  assert.equal(isTrackingParam("$deep_link"), true);
  assert.equal(isTrackingParam("correlation_id"), true);
  assert.equal(isTrackingParam("fbclid"), true);
  assert.equal(isTrackingParam("context"), false);
  assert.equal(isTrackingParam("id"), false);
});

test("filterQuery keeps the untouched parameters byte for byte", () => {
  assert.deepEqual(
    filterQuery("?a=1&b=2&utm_source=x", isTrackingParam),
    { search: "?a=1&b=2", removed: true }
  );
  assert.deepEqual(
    filterQuery("?a=1&b=2", isTrackingParam),
    { search: "?a=1&b=2", removed: false }
  );
  assert.deepEqual(filterQuery("", isTrackingParam), {
    search: "",
    removed: false,
  });
  assert.deepEqual(filterQuery("?utm_source=x", isTrackingParam), {
    search: "",
    removed: true,
  });
});

test("filterQuery handles duplicate, encoded and valueless keys", () => {
  assert.deepEqual(
    filterQuery("?utm_source=a&utm_source=b&id=1", isTrackingParam),
    { search: "?id=1", removed: true }
  );
  assert.deepEqual(
    filterQuery("?utm%5Fsource=a&id=1", isTrackingParam),
    { search: "?id=1", removed: true }
  );
  assert.deepEqual(filterQuery("?fbclid", isTrackingParam), {
    search: "",
    removed: true,
  });
});

test("queryParam reads a raw value without URLSearchParams", () => {
  assert.equal(queryParam("?url=https%3A%2F%2Fexample.com%2F", "url"), "https%3A%2F%2Fexample.com%2F");
  assert.equal(queryParam("?a=1&url=x", "url"), "x");
  assert.equal(queryParam("?a=1", "url"), null);
  assert.equal(queryParam("", "url"), null);
});

/*
 * Regression: inside Thunderbird's content-script sandbox, iterating
 * url.searchParams yields nothing (Gecko wrapper), which silently disabled
 * parameter stripping in 1.0.0. Simulate that here so a future change cannot
 * reintroduce the dependency.
 */
function withBrokenSearchParams(fn) {
  const RealURL = globalThis.URL;
  class BrokenURL extends RealURL {
    get searchParams() {
      return {
        keys: () => [],
        forEach: () => {},
        get: () => null,
        delete: () => {},
      };
    }
  }
  globalThis.URL = BrokenURL;
  try {
    return fn();
  } finally {
    globalThis.URL = RealURL;
  }
}

test("strips parameters even when URLSearchParams is unusable", () => {
  withBrokenSearchParams(() => {
    assert.equal(
      sanitizeUrl(REDDIT_MAIL),
      "https://www.reddit.com/r/CompressOrDie/comments/11u2vso/rcompressordie_lounge/jl9fp68/"
    );
    assert.equal(
      sanitizeUrl("https://www.reddit.com/r/foo/?utm_source=share"),
      "https://www.reddit.com/r/foo/"
    );
  });
});

test("unwraps out.reddit.com even when URLSearchParams is unusable", () => {
  withBrokenSearchParams(() => {
    assert.equal(
      sanitizeUrl("https://out.reddit.com/t3_abc?url=https%3A%2F%2Fexample.com%2Fpost%3Futm_medium%3Demail"),
      "https://example.com/post?utm_medium=email"
    );
    assert.equal(
      sanitizeUrl("https://out.reddit.com/t3_abc?url=https%3A%2F%2Fwww.reddit.com%2Fr%2Ffoo%3Futm_medium%3Demail"),
      "https://www.reddit.com/r/foo"
    );
  });
});

test("strict mode drops the whole query string on Reddit links", () => {
  const link =
    "https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo" +
    "%3Fcontext%3D3%26utm_source%3Dreddit/3/abc/sig";

  assert.equal(sanitizeUrl(link, STRICT), "https://www.reddit.com/r/foo");
  assert.equal(sanitizeUrl(link), "https://www.reddit.com/r/foo?context=3");
});

test("strict mode keeps unsubscribe credentials", () => {
  const link =
    "https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fsettings" +
    "%2Fnotifications%3Funsubscribe%3Dtrue%26token%3Dabc123%26utm_source%3Demail/3/abc/sig";

  assert.equal(
    sanitizeUrl(link, STRICT),
    "https://www.reddit.com/settings/notifications?unsubscribe=true&token=abc123"
  );
});

test("strict mode keeps the fragment", () => {
  const link =
    "https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo" +
    "%3Fcontext%3D3%23comments/1/2/3";

  assert.equal(sanitizeUrl(link, STRICT), "https://www.reddit.com/r/foo#comments");
  assert.equal(sanitizeUrl(link), "https://www.reddit.com/r/foo?context=3#comments");
});

test("strict mode leaves links without a query alone", () => {
  assert.equal(sanitizeUrl("https://www.reddit.com/r/foo/", STRICT), null);
  assert.equal(sanitizeUrl("https://example.com/?utm_source=x", STRICT), null);
});

test("strict mode applies to plain reddit.com links", () => {
  assert.equal(
    sanitizeUrl("https://www.reddit.com/r/foo/?context=3&utm_source=share", STRICT),
    "https://www.reddit.com/r/foo/"
  );
});

test("strict mode ignores unrelated external links", () => {
  assert.equal(sanitizeUrl("https://example.com/article?id=123", STRICT), null);
});

test("rewrites an anchor and records the clean destination", () => {
  const anchor = makeAnchor(REDDIT_MAIL);

  assert.equal(cleanAnchor(anchor), true);
  assert.equal(
    anchor.getAttribute("href"),
    "https://www.reddit.com/r/CompressOrDie/comments/11u2vso/rcompressordie_lounge/jl9fp68/"
  );
  assert.equal(anchor.getAttribute(CLEANED_ATTR), anchor.getAttribute("href"));
  assert.equal(anchor.getAttribute(ORIGINAL_ATTR), REDDIT_MAIL);
  assert.equal(anchor.getAttribute("title"), anchor.getAttribute("href"));
});

test("keeps a sender-supplied tooltip", () => {
  const anchor = makeAnchor(REDDIT_MAIL, "View post");

  assert.equal(cleanAnchor(anchor), true);
  assert.equal(anchor.getAttribute("title"), "View post");
});

test("leaves already clean and unrelated anchors alone", () => {
  const cleanReddit = makeAnchor("https://www.reddit.com/r/foo/");
  const external = makeAnchor("https://example.com/?utm_source=x");

  assert.equal(cleanAnchor(cleanReddit), false);
  assert.equal(cleanAnchor(external), false);
  assert.equal(cleanReddit.getAttribute(CLEANED_ATTR), null);
  assert.equal(external.getAttribute(CLEANED_ATTR), null);
});

test("is idempotent when the same anchor is processed twice", () => {
  const anchor = makeAnchor(REDDIT_MAIL);

  assert.equal(cleanAnchor(anchor), true);
  const cleaned = anchor.getAttribute("href");
  assert.equal(cleanAnchor(anchor), false);
  assert.equal(anchor.getAttribute("href"), cleaned);
});

test("cleans every tracked anchor in a document-like root", () => {
  const anchors = [
    makeAnchor(REDDIT_MAIL),
    makeAnchor("https://www.reddit.com/r/foo/?utm_source=share"),
    makeAnchor("https://example.com/article"),
  ];
  const root = { querySelectorAll: () => anchors };

  assert.equal(cleanAll(root), 2);
  assert.equal(anchors[2].getAttribute("href"), "https://example.com/article");
});

test("tolerates a root without querySelectorAll", () => {
  assert.equal(cleanAll(null), 0);
  assert.equal(cleanAll({}), 0);
});

test("re-cleaning an anchor picks up a changed setting", () => {
  const link =
    "https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo" +
    "%3Fcontext%3D3%26utm_source%3Demail/1/2/3";
  const anchor = makeAnchor(link);

  assert.equal(cleanAnchor(anchor), true);
  assert.equal(anchor.getAttribute("href"), "https://www.reddit.com/r/foo?context=3");

  assert.equal(cleanAnchor(anchor, STRICT), true);
  assert.equal(anchor.getAttribute("href"), "https://www.reddit.com/r/foo");
  assert.equal(anchor.getAttribute("title"), "https://www.reddit.com/r/foo");

  assert.equal(cleanAnchor(anchor, { stripAllQuery: false }), true);
  assert.equal(anchor.getAttribute("href"), "https://www.reddit.com/r/foo?context=3");
});
