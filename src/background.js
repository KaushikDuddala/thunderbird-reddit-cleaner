"use strict";

/*
 * Registers the message display script that rewrites Reddit tracking links.
 *
 * Thunderbird can suspend Manifest V3 backgrounds, so this runs again on every
 * background start. The registration itself survives, so check for it first and
 * skip re-registering instead of letting the API throw.
 */

const SCRIPT_ID = "reddit-link-cleaner";

async function ensureRegistered() {
  const api = browser.scripting && browser.scripting.messageDisplay;
  if (!api || typeof api.registerScripts !== "function") {
    console.error(
      "Reddit Link Cleaner: scripting.messageDisplay is unavailable. " +
        "Thunderbird 128 or newer is required."
    );
    return;
  }

  try {
    const existing = await api.getRegisteredScripts();
    if (Array.isArray(existing) && existing.some((script) => script.id === SCRIPT_ID)) {
      return;
    }
  } catch (error) {
    // Listing is best-effort. Fall through and try to register anyway.
  }

  try {
    await api.registerScripts([
      {
        id: SCRIPT_ID,
        js: ["/src/clean.js"],
        runAt: "document_idle",
      },
    ]);
  } catch (error) {
    console.error(
      "Reddit Link Cleaner: failed to register the message display script.",
      error
    );
  }
}

ensureRegistered();
