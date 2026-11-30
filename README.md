# Reddit Email Link Cleaner for Thunderbird

Reddit notification emails wrap links in a click tracker. This add-on replaces
that URL with the real destination before you click.

Before:

```
https://click.redditmail.com/CL0/https:%2F%2Fwww.reddit.com%2Fr%2Ffoo%2F...
```

After:

```
https://www.reddit.com/r/foo/
```

The click goes straight to Reddit. `click.redditmail.com` never sees it.

## Why I built it

I checked the Thunderbird add-on store first. PixelGuard detects tracking
pixels and links but doesn't rewrite them. Fully Clickable Links turns bare
text into links, not redirects into destinations. Browser tools like uBlock
filters, Redirector, and Léon clean links after the click, in the browser, not
in Thunderbird.

So I wrote a MailExtension. It follows Thunderbird's official
`scripting.messageDisplay` sample.

## What it does

- `click.redditmail.com/...` and other `*.redditmail.com` hosts: decodes the
  percent-encoded destination.
- `out.reddit.com/...?url=...`: reads the `url` parameter.
- Reddit destinations (`reddit.com`, `redd.it`): filters the query. By default
  it drops known tracking keys (`utm_*`, `$deep_link`, `correlation_id`, `ref*`,
  `fbclid`, `gclid`, `mkt_tok`, ...). Turn on *Remove the whole query string* in
  the preferences to drop everything after `?`.
- Other destinations: unwraps the tracker, leaves the destination's query alone.
- `token`, `unsubscribe`, `email`, `sig`, and `signature` survive either way, so
  unsubscribe links still work.
- Everything else is untouched.

## Install

The add-on isn't on addons.thunderbird.net. Clone the repo and run `./build.sh`
(needs only `zip`), or download the XPI from a GitHub release. Tagged versions
are built and attached by GitHub Actions.

Then, in Thunderbird:

1. Open **Tools → Add-ons and Themes**.
2. Click the gear → **Install Add-on From File…**.
3. Pick `dist/reddit-link-cleaner-<version>.xpi`.
4. Restart Thunderbird once if a message that's already open still shows old
   links.

The XPI is unsigned. Release builds normally reject unsigned add-ons, so you
need one of these:

- Set `xpinstall.signatures.required` to `false` under **Settings → General →
  Config Editor**. Some builds honor it; some don't.
- Run Thunderbird Developer Edition or Nightly, which allow unsigned sideloads.
- Use **Tools → Developer Tools → Debug Add-ons → Load Temporary Add-on** and
  pick `manifest.json`. Temporary add-ons vanish when Thunderbird exits.

## Check that it works

Open a Reddit notification email and hover a link. The status bar should show
`https://www.reddit.com/...` rather than `https://click.redditmail.com/...`.
Click it; you should land on Reddit directly. Cleaned links also get a `title`
tooltip with the real URL.

No Reddit email handy? Open
[test/fixtures/reddit-notification.eml](test/fixtures/reddit-notification.eml)
with **File → Open → Message…**.

## How it works

`src/background.js` registers `src/clean.js` for every displayed message with
`browser.scripting.messageDisplay.registerScripts()` (Thunderbird 128+). The
script runs inside the message document, finds `a[href]`, unwraps Reddit
trackers, filters the query, and writes the result back to `href`. A
`MutationObserver` catches changes to the message body.

The one preference lives in `browser.storage.local`. Changing it re-cleans the
open message.

Query filtering uses plain strings. In a Thunderbird content script,
`url.searchParams` hands back an empty iterator, which silently disabled
stripping in 1.0.0. There's a regression test for that.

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

## Limits

- Opaque redirectors. A bare `https://click.redditmail.com/abc123` only
  resolves server-side, so there's no destination in the URL to decode.
  Reddit's current links embed it.
- Truncated plain-text links. If Thunderbird cuts off a long URL in plain-text
  view, the destination may be incomplete. HTML view is fine.
- Tracking pixels stay. Thunderbird blocks remote images by default, which
  catches most of them.

## Development

You need Node.js 20+ (`.nvmrc` pins 22), `zip`, a POSIX shell, and Thunderbird
128+ for manual checks. Python 3 is only for regenerating icons. Nothing to
install: no npm dependencies, no `npm install`.

```sh
npm test                             # 32 unit tests (node:test, offline)
npm run test:watch                   # re-run on file changes
npm run build                        # writes dist/reddit-link-cleaner-<version>.xpi
npm run lint                         # addons-linter via npx (needs network once)
npm run check                        # test + build + lint
python3 tools/make-icons.py          # regenerate icons
```

`src/clean.js` exports its URL helpers under Node, so the tests run the shipped
code. For the reload loop and release steps, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
