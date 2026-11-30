# Contributing

## Requirements

| Tool | Needed for |
| --- | --- |
| Thunderbird 128+ | running the add-on (`scripting.messageDisplay` is 128+) |
| Node.js 20+ | unit tests; `.nvmrc` pins 22 |
| `zip` and a POSIX shell | building the XPI |
| Python 3 (standard library only) | only if you regenerate the icons |

There are no npm dependencies and no `npm install` step. `addons-linter` is
fetched on demand by `npx` for linting.

## Set up

```sh
git clone <your fork URL>
cd thunderbird-reddit-cleaner
npm test          # 32 tests, all offline
./build.sh        # writes dist/reddit-link-cleaner-<version>.xpi
```

## Try a change in Thunderbird

The fastest loop is a temporary add-on, which does not require signing:

1. Open **Tools → Developer Tools → Debug Add-ons** (`about:debugging`).
2. Choose **This Thunderbird** → **Load Temporary Add-on…** → select
   `manifest.json` in this directory.
3. Open a Reddit notification email, or
   `File → Open → Message…` → `test/fixtures/reddit-notification.eml`.
4. Hover a link. The status bar should show the rewritten destination.
5. After editing a file, click **Reload** in `about:debugging` and re-open the
   message.

If Thunderbird refuses the temporary load because an add-on with the same ID
is already installed, use a separate development profile
(`thunderbird -no-remote -P`) or uninstall/sideload the built XPI into the dev
profile instead. Temporary add-ons are removed when Thunderbird exits.

Message display scripts and Manifest V3 backgrounds only run in a normal
window. Running Thunderbird with `--headless` will not exercise the add-on.

## Checks

```sh
npm test             # unit tests, node:test
npm run test:watch   # re-run tests as files change
npm run build        # build the XPI
npm run lint         # addons-linter on the built XPI (needs network once)
npm run check        # all three, in order
```

`addons-linter` reports three warnings for `messagesRead`,
`scripting.messageDisplay`, and `data_collection_permissions`. They are
Firefox-only false positives for a Thunderbird extension; errors must stay at
zero. CI runs `npm run check` on pushes and pull requests.

## Manual test fixture

[test/fixtures/reddit-notification.eml](test/fixtures/reddit-notification.eml)
has one of each case: a Reddit click tracker, a tracker pointing to another
site, an unsubscribe link, a plain Reddit link with tracking parameters, and an
unrelated external link. `test/fixture.test.cjs` asserts what the sanitizer
must produce for it, so the fixture cannot silently drift.

With the default setting, the expected hover URLs are:

```
https://www.reddit.com/r/example/comments/abc123/post_name/?context=3
https://example.com/article?id=123&utm_source=reddit
https://www.reddit.com/settings/notifications?unsubscribe=true&token=abc123
https://www.reddit.com/r/example/
https://example.org/?utm_source=x   (external link, untouched)
```

With *Remove the whole query string* enabled, the first link becomes
`https://www.reddit.com/r/example/comments/abc123/post_name/`, the
unsubscribe link keeps its two parameters, and the external links stay
untouched.

## Code map

- `src/clean.js` — all URL logic and the message-display bootstrap. It exports
  its helpers under Node so tests exercise the shipped code. **Do not use
  `URLSearchParams` here:** its iterator comes back empty inside Thunderbird's
  content-script sandbox, which is why query handling is plain string work.
- `src/background.js` — registers the message display script once per profile
  and re-checks on each background start.
- `options/` — the single `stripAllQuery` setting, stored in
  `browser.storage.local`; changes re-clean the open message.
- `test/` — `node:test` unit and fixture tests.

Keep new URL cases as tests in `test/sanitize.test.cjs`, and add an anchor to
the fixture if the behavior should be checked in Thunderbird too. Only Reddit
destinations get their query filtered; trackers pointing elsewhere are
unwrapped and left alone.

## Release

1. Bump `version` in both `manifest.json` and `package.json`.
2. Run `npm run check` locally.
3. Commit, then `git tag v<version>` and `git push --tags`.
4. `.github/workflows/release.yml` takes over: it verifies the tag matches the
   manifest version, re-runs the checks, builds the XPI, and creates a GitHub
   release with `dist/reddit-link-cleaner-<version>.xpi` attached. Release
   notes are generated from the commits since the previous tag. Do not upload
   the XPI by hand, and do not commit `dist/` — it is gitignored.

The release job uses the repository's `GITHUB_TOKEN` with `contents: write`; no
extra secrets are needed. The XPI is unsigned, so a temporarily loaded add-on
remains the easiest way for contributors to test without changing signature
settings.

## License

MIT. See [LICENSE](LICENSE).
