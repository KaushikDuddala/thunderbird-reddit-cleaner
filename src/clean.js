"use strict";

/*
 * Reddit Email Link Cleaner
 *
 * Reddit wraps every link in its notification emails in a click tracker, e.g.
 *
 *   https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fr%2F...%2F
 *       %3F$deep_link=true%26correlation_id=...%26ref_source=email/3/<id>/<sig>
 *
 * The real destination is the percent-encoded second path segment. This script
 * decodes it, drops tracking parameters, and writes the clean URL back to the
 * anchor's href, so Thunderbird opens the destination directly.
 *
 * The "remove the whole query string" option (see options/) makes it drop every
 * parameter except the ones a link needs to work.
 *
 * The file is also loadable from Node for tests: the helpers are exported
 * through module.exports and the message-display bootstrap only runs when a
 * document exists.
 *
 * Query handling deliberately works on plain strings. Iterating
 * url.searchParams inside a Thunderbird content script returns an empty
 * iterator (Gecko's cross-compartment wrapper), which silently broke parameter
 * stripping in 1.0.0, so nothing here may depend on URLSearchParams.
 */

(function () {
  // Query parameters that exist only to identify the recipient or the click.
  // Keys are compared lower-cased.
  const TRACKING_PARAMS = new Set([
    // Reddit newsletter / click tracking
    "$deep_link",
    "correlation_id",
    "post_fullname",
    "ref",
    "ref_campaign",
    "ref_screen_name",
    "ref_share_id",
    "ref_source",
    "share_id",
    "share_source",
    "rdt",
    "rdt_cid",

    // Common marketing and click identifiers
    "fbclid",
    "gclid",
    "dclid",
    "gbraid",
    "wbraid",
    "msclkid",
    "twclid",
    "ttclid",
    "yclid",
    "li_fat_id",
    "igshid",
    "igsh",
    "mc_cid",
    "mc_eid",
    "mkt_tok",
    "_hsenc",
    "_hsmi",
    "__hssc",
    "__hstc",
    "hstc",
    "hsctatracking",
    "oly_anon_id",
    "oly_enc_id",
    "vero_id",
    "vero_conv",
    "_ga",
    "_gl",
    "trk",
    "trkcampaign",
    "trkinfo",
    "sc_campaign",
    "sc_channel",
    "sc_content",
    "sc_medium",
    "sc_outcome",
    "sc_geo",
    "sc_country",
    "elqtrackid",
    "elqtrack",
    "wt.mc_id",
  ]);

  const TRACKING_PREFIXES = ["utm_", "pk_", "mtm_", "hsa_", "matomo_"];

  // Parameters that make a link work (unsubscribe, sign-in, verification).
  // They survive even in "remove the whole query string" mode.
  const PRESERVED_PARAMS = new Set([
    "token",
    "unsubscribe",
    "email",
    "sig",
    "signature",
  ]);

  const DEFAULT_SETTINGS = { stripAllQuery: false };

  const CLEANED_ATTR = "data-reddit-link-cleaner";
  const ORIGINAL_ATTR = "data-reddit-link-original";

  function isTrackingParam(key) {
    if (typeof key !== "string" || key === "") {
      return false;
    }
    const lower = key.toLowerCase();
    if (TRACKING_PARAMS.has(lower)) {
      return true;
    }
    return TRACKING_PREFIXES.some((prefix) => lower.startsWith(prefix));
  }

  function isPreservedParam(key) {
    return PRESERVED_PARAMS.has(key.toLowerCase());
  }

  function decodeKey(raw) {
    try {
      return decodeURIComponent(raw.replace(/\+/g, " "));
    } catch (error) {
      return raw;
    }
  }

  /*
   * Drops every query parameter for which shouldRemove returns true, keeping
   * the remaining ones byte for byte. Returns the new "?..." string (or "" when
   * nothing is left) and whether anything was removed.
   */
  function filterQuery(search, shouldRemove) {
    const body = search.startsWith("?") ? search.slice(1) : search;
    if (body === "") {
      return { search: "", removed: false };
    }

    const kept = [];
    let removed = false;
    for (const part of body.split("&")) {
      const rawKey = part.split("=")[0];
      if (shouldRemove(decodeKey(rawKey))) {
        removed = true;
      } else {
        kept.push(part);
      }
    }

    if (!removed) {
      return { search, removed: false };
    }
    return {
      search: kept.length === 0 ? "" : "?" + kept.join("&"),
      removed: true,
    };
  }

  // Returns the raw value of a query parameter, or null when it is absent.
  function queryParam(search, name) {
    const body = search.startsWith("?") ? search.slice(1) : search;
    if (body === "") {
      return null;
    }
    for (const part of body.split("&")) {
      const equals = part.indexOf("=");
      const rawKey = equals === -1 ? part : part.slice(0, equals);
      if (decodeKey(rawKey) !== name) {
        continue;
      }
      return equals === -1 ? "" : part.slice(equals + 1);
    }
    return null;
  }

  /*
   * Returns url with its query string filtered, or the original href when
   * nothing was dropped. Rebuilt from strings so the result is independent of
   * URLSearchParams (see the note at the top of this file).
   */
  function withFilteredQuery(url, shouldRemove) {
    const href = url.href;
    const hashIndex = href.indexOf("#");
    const hash = hashIndex === -1 ? "" : href.slice(hashIndex);
    const beforeHash = hashIndex === -1 ? href : href.slice(0, hashIndex);
    const queryIndex = beforeHash.indexOf("?");
    const base =
      queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex);
    const search = queryIndex === -1 ? "" : beforeHash.slice(queryIndex);

    const filtered = filterQuery(search, shouldRemove);
    if (!filtered.removed) {
      return href;
    }
    return base + filtered.search + hash;
  }

  // Accepts either a fully formed URL or a percent-encoded one and returns a
  // URL object for http(s) destinations, otherwise null.
  function tryDecodeHttpUrl(value) {
    if (typeof value !== "string" || value === "") {
      return null;
    }

    let candidate = value;
    if (!/^https?:\/\//i.test(candidate)) {
      try {
        candidate = decodeURIComponent(candidate);
      } catch (error) {
        return null;
      }
    }

    if (!/^https?:\/\//i.test(candidate)) {
      return null;
    }

    try {
      const url = new URL(candidate);
      return url.protocol === "http:" || url.protocol === "https:" ? url : null;
    } catch (error) {
      return null;
    }
  }

  /*
   * click.redditmail.com/<prefix>/<encoded destination>/<tracking id>/<signature>
   *
   * Reddit percent-encodes the destination, so raw "/" characters only separate
   * the destination from the tracking suffix. Scan the leading path segments for
   * the first one that decodes to an http(s) URL.
   */
  function unwrapRedditMail(url) {
    const parts = url.pathname.split("/").filter(Boolean);

    for (let index = 0; index < Math.min(parts.length, 4); index += 1) {
      const candidate = tryDecodeHttpUrl(parts[index]);
      if (candidate) {
        return candidate;
      }
    }

    if (parts.length > 1) {
      return tryDecodeHttpUrl(parts.slice(1).join("/"));
    }

    return null;
  }

  // out.reddit.com/<post id>?url=<encoded destination>&...
  function unwrapOutReddit(url) {
    const value = queryParam(url.search, "url");
    if (value === null) {
      return null;
    }
    return tryDecodeHttpUrl(value);
  }

  function unwrapTracking(url) {
    const host = url.hostname.toLowerCase();

    if (host === "redditmail.com" || host.endsWith(".redditmail.com")) {
      return unwrapRedditMail(url);
    }
    if (host === "out.reddit.com") {
      return unwrapOutReddit(url);
    }
    return null;
  }

  function isRedditHost(host) {
    const lower = host.toLowerCase();
    return (
      lower === "reddit.com" ||
      lower.endsWith(".reddit.com") ||
      lower === "redd.it" ||
      lower.endsWith(".redd.it")
    );
  }

  function normalizeSettings(options) {
    return {
      stripAllQuery: Boolean(options && options.stripAllQuery),
    };
  }

  /*
   * Returns the clean URL for a link, or null when the link should be left
   * untouched. Non-Reddit links are deliberately not modified, so this add-on
   * does nothing to unrelated mail.
   */
  function sanitizeUrl(raw, options) {
    if (typeof raw !== "string" || raw.trim() === "") {
      return null;
    }

    const settings = normalizeSettings(options);
    const shouldRemove = settings.stripAllQuery
      ? (key) => !isPreservedParam(key)
      : isTrackingParam;

    let url;
    try {
      url = new URL(raw);
    } catch (error) {
      return null;
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    const unwrapped = unwrapTracking(url);
    if (unwrapped) {
      // Reddit's click tracker always gets unwrapped, but the query string of a
      // non-Reddit destination belongs to that site, so it is left alone.
      if (!isRedditHost(unwrapped.hostname)) {
        const href = unwrapped.href;
        return href === raw ? null : href;
      }
      const cleaned = withFilteredQuery(unwrapped, shouldRemove);
      return cleaned === raw ? null : cleaned;
    }

    // Plain reddit.com / redd.it links can still carry tracking parameters
    // (for example share links with utm_* values).
    if (isRedditHost(url.hostname)) {
      const cleaned = withFilteredQuery(url, shouldRemove);
      return cleaned === raw ? null : cleaned;
    }

    return null;
  }

  /*
   * Rewrites a single anchor. Works with any object exposing the DOM attribute
   * methods, which keeps it testable outside Thunderbird.
   *
   * The untouched href is remembered so that changing the option can re-clean
   * a link that was already rewritten.
   */
  function cleanAnchor(anchor, options) {
    const current = anchor.getAttribute("href");
    if (!current) {
      return false;
    }

    const original = anchor.getAttribute(ORIGINAL_ATTR) || current;
    const cleaned = sanitizeUrl(original, options) || original;

    if (cleaned === current) {
      return false;
    }

    if (!anchor.hasAttribute(ORIGINAL_ATTR)) {
      anchor.setAttribute(ORIGINAL_ATTR, original);
    }

    const previous = anchor.getAttribute(CLEANED_ATTR);
    anchor.setAttribute("href", cleaned);
    anchor.setAttribute(CLEANED_ATTR, cleaned);

    // Show the real destination on hover when the sender did not supply a
    // meaningful tooltip of its own. `previous` identifies a title we wrote
    // ourselves, so it can be refreshed after an option change.
    if (
      !anchor.hasAttribute("title") ||
      anchor.getAttribute("title") === previous
    ) {
      anchor.setAttribute("title", cleaned);
    }
    return true;
  }

  function cleanAll(root, options) {
    if (!root || typeof root.querySelectorAll !== "function") {
      return 0;
    }
    let changed = 0;
    for (const anchor of root.querySelectorAll("a[href]")) {
      if (cleanAnchor(anchor, options)) {
        changed += 1;
      }
    }
    return changed;
  }

  const api = {
    sanitizeUrl,
    isTrackingParam,
    isPreservedParam,
    filterQuery,
    queryParam,
    withFilteredQuery,
    unwrapRedditMail,
    unwrapOutReddit,
    unwrapTracking,
    cleanAnchor,
    cleanAll,
    CLEANED_ATTR,
    ORIGINAL_ATTR,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalThis.RedditLinkCleaner = api;
  }

  // ---- Message display bootstrap -----------------------------------------

  if (typeof document === "undefined") {
    return;
  }

  let settings = normalizeSettings(DEFAULT_SETTINGS);
  let warnedAboutStorage = false;

  function storageAvailable() {
    return (
      typeof browser !== "undefined" &&
      browser.storage &&
      browser.storage.local &&
      typeof browser.storage.local.get === "function"
    );
  }

  async function loadSettings() {
    if (!storageAvailable()) {
      return normalizeSettings(DEFAULT_SETTINGS);
    }
    try {
      const stored = await browser.storage.local.get(DEFAULT_SETTINGS);
      return normalizeSettings(stored);
    } catch (error) {
      if (!warnedAboutStorage) {
        warnedAboutStorage = true;
        console.warn(
          "Reddit Link Cleaner: could not read the settings, using defaults.",
          error
        );
      }
      return normalizeSettings(DEFAULT_SETTINGS);
    }
  }

  // Keeps the visible message in sync when the option is changed.
  function watchSettings() {
    if (
      typeof browser === "undefined" ||
      !browser.storage ||
      !browser.storage.onChanged ||
      typeof browser.storage.onChanged.addListener !== "function"
    ) {
      return;
    }

    browser.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !changes.stripAllQuery) {
        return;
      }
      settings = normalizeSettings({
        stripAllQuery: changes.stripAllQuery.newValue,
      });
      cleanAll(document, settings);
    });
  }

  async function start() {
    settings = await loadSettings();
    cleanAll(document, settings);
    watchSettings();

    const target = document.body || document.documentElement;
    if (!target || typeof MutationObserver === "undefined") {
      return;
    }

    // Messages are normally static, but re-render when remote content loads or
    // the message is switched. Re-run on inserted nodes.
    let pending = false;
    const observer = new MutationObserver(() => {
      if (pending) {
        return;
      }
      pending = true;
      setTimeout(() => {
        pending = false;
        cleanAll(document, settings);
      }, 100);
    });
    observer.observe(target, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
