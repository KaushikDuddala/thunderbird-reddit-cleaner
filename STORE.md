# addons.thunderbird.net submission

Use this when submitting `dist/reddit-link-cleaner-1.1.0.xpi` to ATN. Nothing in
the XPI is minified, transpiled, or bundled, so the repository is the source
code; no separate source archive is needed.

## Listing fields

**Name**

```
Reddit Email Link Cleaner for Thunderbird
```

**Summary**

```
Turn Reddit email click trackers into direct Reddit links before you click.
```

**Description**

```
Reddit notification emails hide their real links behind click-tracking URLs.
This add-on replaces those URLs in the displayed message before you click, so
the click goes straight to Reddit instead of passing through Reddit's click
tracker.

It handles click.redditmail.com and other *.redditmail.com links, plus
out.reddit.com links. On reddit.com and redd.it destinations it also removes
known tracking parameters such as utm_*, correlation_id, and ref_source. A
preference lets you remove the whole query string instead; unsubscribe and
sign-in parameters (token, unsubscribe, email, sig, signature) are kept so
those links still work.

Links to other sites are unwrapped but their query strings are left alone.
Unrelated mail and non-Reddit links are not changed.

The add-on stores one preference locally in the Thunderbird profile. It does
not collect or transmit any data.
```

**Privacy policy** (paste the full text into the privacy policy field, not a
link to this file)

```
Reddit Email Link Cleaner for Thunderbird collects no user data.

To clean displayed messages, the add-on inspects anchor elements in the
message currently being displayed and rewrites href attributes that contain
Reddit tracking URLs. It does not send message contents, addresses, links,
credentials, or any other user data to the developer or to third parties. It
does not use analytics, telemetry, remote services, or cookies.

The add-on stores one optional preference, "Remove the whole query string", in
browser.storage.local in the Thunderbird profile. That setting stays on the
device and is not transmitted.

Clicking a cleaned link is an ordinary user-initiated navigation to the link
destination. The add-on does not make network requests on the user's behalf.
```

**Categories**

- Privacy & Security
- Feeds, News & Blogging

**Version**

```
1.1.0
```

**Compatibility**

Thunderbird 128.0 and later.

**Support website**

```
https://github.com/KaushikDuddala/thunderbird-reddit-cleaner/issues
```

**Source code**

```
https://github.com/KaushikDuddala/thunderbird-reddit-cleaner
```

## Build and test information for reviewers

The XPI is a plain zip of the repository files listed in `build.sh`; no
transpilation, minification, bundling, or remote code is involved. The build
needs Node.js 20+ only for tests and `zip` for packaging. There are no npm
dependencies.

```sh
git clone https://github.com/KaushikDuddala/thunderbird-reddit-cleaner.git
cd thunderbird-reddit-cleaner
npm test       # 33 tests, offline
npm run build  # writes dist/reddit-link-cleaner-1.1.0.xpi
npm run lint   # addons-linter via npx; needs network once
```

`npm run check` runs all three. The Firefox-oriented linter reports two known
warnings and no errors: `messagesRead` is a Thunderbird permission, and
`scripting.messageDisplay` is a Thunderbird-only API. Thunderbird 128+ is
required to exercise the behavior.

## Manual test

No account or test credentials are needed. The reviewer can:

1. Install the XPI in Thunderbird 128 or later.
2. Use **File → Open → Message…** and open
   `test/fixtures/reddit-notification.eml`.
3. Hover a Reddit link. The status bar should show a direct `reddit.com` or
   `redd.it` URL, not `click.redditmail.com`.
4. In the add-on preferences, enable **Remove the whole query string**, then
   re-open the message. Reddit tracking parameters disappear while the
   unsubscribe link keeps its token.
5. Confirm the external example.com/example.org links are unchanged.

The expected cleaned URLs are listed in `CONTRIBUTING.md` and enforced by
`test/fixture.test.cjs`.

## Permission rationale

- `messagesRead`: lets the registered message display script access the
  displayed message so it can rewrite Reddit link anchors.
- `scripting`: registers that message display script.
- `storage`: saves the single "Remove the whole query string" preference.

## Submission checklist

- [x] Manifest ID is stable and not `@local`.
- [x] Manifest declares `data_collection_permissions.required: ["none"]`.
- [x] Name follows the Thunderbird listing convention.
- [x] Homepage and source URLs point to the public repository.
- [x] MIT license is in the repository and included in the XPI.
- [x] Full privacy policy text is ready for the listing field.
- [x] Tests, build, and addons-linter pass with zero errors.
- [x] Reviewer test fixture requires no account.
