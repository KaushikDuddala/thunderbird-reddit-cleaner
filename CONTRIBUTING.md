# Contributing

## Requirements

| Tool | Needed for |
| --- | --- |
| Thunderbird 128+ | running the add-on (`scripting.messageDisplay` is 128+) |
| Node.js 20+ | unit tests; `.nvmrc` pins 22 |
| `zip` and a POSIX shell | building the XPI |
| Python 3 (standard library only) | only if you regenerate the icons |

No npm dependencies. `addons-linter` is pulled by `npx` when you lint.

## Set up

```sh
git clone <your fork URL>
cd thunderbird-reddit-cleaner
npm test          # 32 tests, all offline
./build.sh        # writes dist/reddit-link-cleaner-<version>.xpi
```

## Try your change in Thunderbird

Use a temporary add-on. No signing needed.

1. Open **Tools → Developer Tools → Debug Add-ons** (`about:debugging`).
2. Choose **This Thunderbird** → **Load Temporary Add-on…** → select
   `manifest.json` in this directory.
3. Open a Reddit notification email, or
   `File → Open → Message…` → `test/fixtures/reddit-notification.eml`.
4. Hover a link. The status bar should show the rewritten destination.
5. After editing a file, click **Reload** in `about:debugging` and re-open the
   message.

If an installed copy already claims the extension ID, Thunderbird may refuse
the temporary load. Use a separate dev profile (`thunderbird -no-remote -P`),
or uninstall the add-on and sideload your build into that profile. Temporary
add-ons go away when Thunderbird exits.

Headless Thunderbird won't exercise this add-on: message display scripts and
Manifest V3 backgrounds only run with a normal window.

## Checks

```sh
npm test             # unit tests, node:test
npm run test:watch   # re-run tests as files change
npm run build        # build the XPI
npm run lint         # addons-linter on the built XPI (needs network once)
npm run check        # all three, in order
```

`addons-linter` always reports three warnings: `messagesRead`,
`scripting.messageDisplay`, and `data_collection_permissions`. They're
Firefox-only false positives for a Thunderbird extension. Errors must stay at
zero. CI runs `npm run check` on pushes to `main` and on pull requests.

## Manual test fixture

[test/fixtures/reddit-notification.eml](test/fixtures/reddit-notification.eml)
has one of each case: a Reddit click tracker, a tracker pointing to another
site, an unsubscribe link, a plain Reddit link with tracking parameters, and an
unrelated external link. `test/fixture.test.cjs` asserts the expected output, so
the fixture can't drift.

Default results, in anchor order:

```
https://www.reddit.com/r/example/comments/abc123/post_name/?context=3
https://example.com/article?id=123&utm_source=reddit
https://www.reddit.com/settings/notifications?unsubscribe=true&token=abc123
https://www.reddit.com/r/example/
https://example.org/?utm_source=x   (external link, untouched)
```

With *Remove the whole query string* on, the first URL loses `?context=3`. The
unsubscribe URL keeps both parameters, and the external URLs don't change.

## Code map

- `src/clean.js` — URL logic and the message-display bootstrap. It exports
  helpers under Node. Don't reach for `URLSearchParams`: its iterator is empty
  inside Thunderbird's content-script sandbox, so query filtering is string
  work.
- `src/background.js` — registers the message display script once per profile,
  re-checking on each background start.
- `options/` — the single `stripAllQuery` setting, stored in
  `browser.storage.local`. Changes re-clean the open message.
- `test/` — `node:test` unit and fixture tests.

Add new URL cases to `test/sanitize.test.cjs`. Add an anchor to the fixture too
if you want to check it in Thunderbird. Query filtering applies only to Reddit
destinations; a tracker pointing elsewhere gets unwrapped and nothing more.

## Release

1. Bump `version` in `manifest.json` and `package.json`.
2. Run `npm run check`.
3. Commit, then `git tag v<version>` and `git push --tags`.

`.github/workflows/release.yml` does the rest: it checks the tag against the
manifest version, re-runs the checks, builds the XPI, and publishes a GitHub
release with `dist/reddit-link-cleaner-<version>.xpi` attached. Notes come from
commits since the last tag. Don't upload by hand, and don't commit `dist/`.

The job uses the repo's `GITHUB_TOKEN` with `contents: write`; no other secrets.
The XPI is unsigned, so a temporary add-on is still the easiest local test.

## License

MIT. [LICENSE](LICENSE).
