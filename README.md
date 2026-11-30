# Reddit Email Link Cleaner (Thunderbird)

A small Thunderbird add-on that rewrites the click-tracking links in Reddit
notification emails so they point at the real destination.

Before:

```
https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo%2F...
```

After:

```
https://www.reddit.com/r/foo/
```

Clicking a link now opens the destination directly instead of bouncing through
`click.redditmail.com`, which is the part that records the click.

## Why a new add-on

I checked the Thunderbird add-on store first. Nothing currently does this:

- **PixelGuard** only *detects* tracking pixels/links; it does not rewrite them.
- **Fully Clickable Links** only turns bare URLs into links; it does not unwrap
  redirects.
- Browser-side tools (uBlock filters, Redirector, Léon) clean links *after* they
  are clicked in a browser, not inside Thunderbird.

So this is a purpose-built MailExtension. It follows Thunderbird's official
`scripting.messageDisplay` sample.

## What it handles

- `click.redditmail.com/...` (and other `*.redditmail.com` hosts): decodes the
  percent-encoded destination.
- `out.reddit.com/...?url=...`: unwraps the `url` parameter.
- **Reddit destinations** (`reddit.com`, `redd.it`): the query string is
  cleaned. By default only tracking parameters (`utm_*`, `$deep_link`,
  `correlation_id`, `ref*`, `fbclid`, `gclid`, `mkt_tok`, ...) are dropped;
  enable *Remove the whole query string* in the add-on's preferences to drop
  everything after the `?`.
- **Non-Reddit destinations**: the tracker is unwrapped, but the destination's
  own query string is left exactly as the site wrote it.
- Auth-style parameters (`token`, `unsubscribe`, `email`, `sig`, `signature`)
  are always preserved, so unsubscribe links keep working.
- Links that are not Reddit links or Reddit click trackers are not modified, so
  the add-on does nothing to unrelated mail.

## Install

The add-on is not on addons.thunderbird.net, so install it from a local build:

1. Clone this repository and run `./build.sh` (needs only `zip`), or grab the
   `.xpi` from a GitHub release. Tagged versions are built and attached to
   releases automatically by GitHub Actions.
2. In Thunderbird: **Tools → Add-ons and Themes**.
3. Click the gear icon → **Install Add-on From File…**.
4. Pick `dist/reddit-link-cleaner-<version>.xpi`.
5. Restart Thunderbird once if links in an already-open message do not update.

The XPI is unsigned. Thunderbird release builds normally require signed
add-ons, so one of these applies:

- Set `xpinstall.signatures.required` to `false` in
  **Settings → General → Config Editor** (works on Thunderbird ESR and release
  builds in many configurations, but it is not guaranteed).
- Use **Developer Edition** or **Nightly**, which allow unsigned sideloads.
- Use **Tools → Developer Tools → Debug Add-ons → Load Temporary Add-on** and
  select `manifest.json`. Temporary add-ons disappear when Thunderbird exits.

## Verify it is working

Open any Reddit notification email and hover a link:

- The status bar should show `https://www.reddit.com/...`, not
  `https://click.redditmail.com/...`.
- Clicking the link should land on Reddit directly.
- Cleaned links also get a `title` tooltip with the real destination.

There is a ready-made email at
[test/fixtures/reddit-notification.eml](test/fixtures/reddit-notification.eml)
for manual checks; open it with **File → Open → Message…**.

## How it works

- `src/background.js` registers `src/clean.js` for every displayed message via
  `browser.scripting.messageDisplay.registerScripts()` (Thunderbird 128+).
- `src/clean.js` runs inside the message document, finds `a[href]`, decodes any
  Reddit tracking wrapper, filters the query string, and writes the clean URL
  back to `href`. A `MutationObserver` re-runs if the message body changes.
- `options/` holds the preferences page. The setting lives in
  `browser.storage.local`; a displayed message re-cleans when it changes.

Query handling works on plain strings on purpose. Iterating
`url.searchParams` inside a Thunderbird content script returns an empty
iterator, which silently disabled parameter stripping in 1.0.0 — there is a
regression test for it.

## Repository layout

```
manifest.json       extension manifest (Manifest V3, Thunderbird 128+)
src/background.js   registers the message display script
src/clean.js        URL unwrapping and query filtering (also loaded by the tests)
options/            preferences page for the "remove whole query" option
test/               unit tests + a manually loadable .eml fixture
tools/              icon generator
build.sh            packs the XPI into dist/
CONTRIBUTING.md     dev setup, reload loop, release steps
.github/            CI workflow
```

## Limitations

- **Opaque redirectors.** If a tracking link does not contain the destination
  (for example a bare `https://click.redditmail.com/abc123` that only resolves
  server-side), it cannot be unwrapped without a network request. Reddit's
  current links embed the destination, so this is not an issue today.
- **Truncated plain-text links.** If Thunderbird truncates a very long URL in
  plain-text view, the full destination may be unavailable. HTML view is fine.
- **Tracking pixels are not removed.** This add-on is about links only.
  Thunderbird already blocks remote images by default, which stops most pixels.

## Development

Requirements: Node.js 20+ (`.nvmrc` pins 22), `zip`, a POSIX shell, and
Thunderbird 128+ to try changes. Python 3 is only needed to regenerate icons.
There are no npm dependencies and no `npm install` step.

```sh
npm test                             # 32 unit tests (node:test, offline)
npm run test:watch                   # re-run on file changes
npm run build                        # writes dist/reddit-link-cleaner-<version>.xpi
npm run lint                         # addons-linter via npx (needs network once)
npm run check                        # test + build + lint
python3 tools/make-icons.py          # regenerate icons
```

The URL helpers are exported from `src/clean.js` when loaded under Node, so the
tests exercise the real code, not a copy. For the temporary-add-on reload loop,
fixture walkthrough, and release steps, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE). There are no runtime dependencies.
