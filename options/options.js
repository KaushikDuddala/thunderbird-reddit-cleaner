"use strict";

const DEFAULT_SETTINGS = { stripAllQuery: false };

const checkbox = document.getElementById("strip-all-query");
const status = document.getElementById("status");

let statusTimer = null;

function showStatus(message) {
  status.textContent = message;
  if (statusTimer) {
    clearTimeout(statusTimer);
  }
  if (!message) {
    return;
  }
  statusTimer = setTimeout(() => {
    statusTimer = null;
    status.textContent = "";
  }, 2000);
}

async function load() {
  try {
    const stored = await browser.storage.local.get(DEFAULT_SETTINGS);
    checkbox.checked = Boolean(stored.stripAllQuery);
  } catch (error) {
    console.error("Reddit Link Cleaner: could not read settings.", error);
    status.textContent = "Could not read the saved setting.";
  }
}

checkbox.addEventListener("change", async () => {
  const value = checkbox.checked;
  try {
    await browser.storage.local.set({ stripAllQuery: value });
    showStatus("Saved.");
  } catch (error) {
    console.error("Reddit Link Cleaner: could not save settings.", error);
    checkbox.checked = !value;
    showStatus("Could not save the setting.");
  }
});

load();
