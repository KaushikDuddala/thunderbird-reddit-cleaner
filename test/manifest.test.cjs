"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const manifest = require("../manifest.json");
const packageJson = require("../package.json");

test("manifest carries the store submission metadata", () => {
  assert.match(manifest.name, / for Thunderbird$/);
  assert.equal(manifest.version, packageJson.version);
  assert.equal(
    manifest.homepage_url,
    "https://github.com/KaushikDuddala/thunderbird-reddit-cleaner"
  );

  const gecko = manifest.browser_specific_settings.gecko;
  assert.equal(
    gecko.id,
    "kaushikduddala.reddit-link-cleaner@addons.thunderbird.net"
  );
  assert.equal(gecko.strict_min_version, "128.0");
  assert.deepEqual(gecko.data_collection_permissions, { required: ["none"] });
});
