# Changelog

## 1.2.0 — issue & PR backlog burn-down (2026-12-06)

Second community-revival release: burns down the remaining actionable upstream issues and open
pull requests on ftlabs/fastclick. 52 tests, all passing; `lib/fastclick.d.ts` shipped.

### Fixed (upstream issues / PRs)

| Issue / PR | Problem | Fix |
| --- | --- | --- |
| [#574](https://github.com/ftlabs/fastclick/issues/574) (10 👍) | Chrome's passive-by-default intervention on body-attached touchstart/touchmove silently ignored `preventDefault()` and flooded the console with "[Intervention]" warnings | touchstart/touchend/touchcancel register with an explicit `{passive: false}` wherever option bags are supported |
| [#508](https://github.com/ftlabs/fastclick/issues/508) / PR [#509](https://github.com/ftlabs/fastclick/pull/509) | `touch.identifier` threw when `targetTouches` was empty | onTouchStart bails out when no touch is present |
| [#604](https://github.com/ftlabs/fastclick/issues/604) | Shadow DOM contents unclickable on iOS: touch events retarget to the host | event targets resolved through `composedPath()` when available |
| [#408](https://github.com/ftlabs/fastclick/issues/408), [#417](https://github.com/ftlabs/fastclick/issues/417), [#476](https://github.com/ftlabs/fastclick/issues/476) / PRs [#381](https://github.com/ftlabs/fastclick/pull/381), [#449](https://github.com/ftlabs/fastclick/pull/449), [#211](https://github.com/ftlabs/fastclick/pull/211) | synthetic clicks broke caret/focus in contenteditable regions (Draft.js et al.) | contenteditable targets are focused natively; the real click passes through |
| [#376](https://github.com/ftlabs/fastclick/issues/376) | reset inputs treated as focusable text fields, breaking form reset | `input[type=reset]` joins the submit/button control list |
| PRs [#320](https://github.com/ftlabs/fastclick/pull/320), [#286](https://github.com/ftlabs/fastclick/pull/286) | horizontal scroll drift did not cancel taps (vertical only) | `scrollStartX` recorded and checked with the same 5px threshold |
| [#588](https://github.com/ftlabs/fastclick/issues/588), [#589](https://github.com/ftlabs/fastclick/issues/589) / PR [#308](https://github.com/ftlabs/fastclick/pull/308) | frameworks/webviews listening for mousedown/mouseup got nothing (preventDefault suppresses compat mouse events) | new opt-in `simulateMouseEvents` option replays mousedown → mouseup → click |
| PRs [#403](https://github.com/ftlabs/fastclick/pull/403), [#448](https://github.com/ftlabs/fastclick/pull/448) | `needsclick`/`needsfocus` only honoured the exact tapped node | both classes now apply to a whole subtree (ancestor walk) |
| [#387](https://github.com/ftlabs/fastclick/issues/387) / PRs [#195](https://github.com/ftlabs/fastclick/pull/195), [#452](https://github.com/ftlabs/fastclick/pull/452) | taps on SVG elements errored / never synthesised a click | covered by the classList-based checks (v1.1.0); now regression-tested |
| [#584](https://github.com/ftlabs/fastclick/issues/584), [#492](https://github.com/ftlabs/fastclick/issues/492), [#607](https://github.com/ftlabs/fastclick/issues/607) | no TypeScript types; bundler (webpack/Nuxt) friction | `lib/fastclick.d.ts` shipped + `types` in package exports; ESM entry documented |

### Resolved by v1.1.0 (verified, no new work needed)

#511, #530, #567, #571 (focus/`InvalidStateError` family → selection allowlist), #398 (= #150 constructor guard), #196 (device clock forward/back → `delta >= 0` guard), #405 (the Origami/`CustomEvent` line died with the Closure REST build), #608 (BlackBerry UA → #251 fix), #546/#550/#554/#557/#562/#564 (iOS 11.3 timestamp family → timestamp sanitisation), #558/#576/#581/#585/#360/#361/#328/#307/#415 (input-type exclusion family → allowlist), #473 (textarea caret), #494 (destroy restore), #479 (`targetElement` guards).

### Won't fix / not actionable (reasons)

* #534 (`:active` delay): browser CSS behaviour on touch devices, not library code.
* #586 (audio in Vue on iOS): synthetic clicks are untrusted by design; media playback requires a real user gesture — drive media from touchstart/touchend instead.
* #482: reporter confirms fine on real devices (Chrome emulator warning only).
* #186, #592, #573: framework-specific reports with no reproducible library defect.
* #566, #580, #582, #609: no reproducible defect in the current code; label/select/input paths are regression-tested.
* #502, #495, #422 ("is this project dead?"): answered by this revival.
* #579 (logo), #536 (CDN): non-code; a CDN note is added to the README instead.

### Behaviour changes

* touchstart/touchend/touchcancel listeners are registered with `{passive: false}` where supported (fixes the issue #574 console spam and silently-ignored `preventDefault()`; no other functional change).
* `needsclick`/`needsfocus` now inherit down the tree — wrappers carrying these classes make every descendant native (the requested upstream behaviour, PRs #403/#448).
* contenteditable taps no longer synthesise a click; the native click (with its delay) remains.
* New option `simulateMouseEvents` (default `false`).

## 1.1.0 — community revival (2026-12-06)

Upstream [ftlabs/fastclick](https://github.com/ftlabs/fastclick) was archived on GitHub and has
not received a code change since 2021-02-12 (last release: 1.0.6). This release is a community
revival: the original ES5/UMD codebase and public API are preserved, with fixes for long-standing
issues, performance and robustness improvements, an ESM build, and the first automated test suite
in the project's history (42 tests, `npm test`).

### Fixed (mapped to upstream issues)

| Issue | Problem | Fix |
| --- | --- | --- |
| [#358](https://github.com/ftlabs/fastclick/issues/358) | `InvalidStateError` when focusing `input[type=number]` (most-voted open issue, 19 👍) | `focus()` now uses an allowlist of selection-supporting input types (text/search/url/tel/password) and falls back to plain `focus()`; wrapped in try/catch. Also future-proofs the #160/#486 exclusions. |
| [#549](https://github.com/ftlabs/fastclick/issues/549) | Clicks stop working on iOS 11.3 after resuming from background (26 👍) | Event timestamps are sanitised: negative/NaN/undefined `event.timeStamp` falls back to a monotonic clock, so tap-delay comparisons stay valid. |
| [#548](https://github.com/ftlabs/fastclick/issues/548) | Keyboard does not come up on instant taps in iOS 11.3 (13 👍) | Same timestamp sanitisation — touchstart is no longer swallowed by phantom-click prevention after a resume. |
| [#450](https://github.com/ftlabs/fastclick/issues/450) / [#514](https://github.com/ftlabs/fastclick/issues/514) | Library is unnecessary (and a regression risk) on iOS 9.3+ | `notNeeded()` now parses the iOS version and disables attaching on iOS ≥ 9.3 with an optimized viewport (`width=device-width` or `user-scalable=no`). New `forceActive` option to override. |
| [#371](https://github.com/ftlabs/fastclick/issues/371) | `TypeError: null is not an object (evaluating 'layer.style')` | `notNeeded()` guards layer `.style` access; the constructor validates the layer and throws a descriptive `TypeError` for non-elements. |
| [#150](https://github.com/ftlabs/fastclick/issues/150) | `Cannot set property 'trackingClick' of undefined` when the constructor is invoked without `new` | Constructor auto-instantiates (`instanceof` guard). |
| [#71](https://github.com/ftlabs/fastclick/issues/71) | touchstart/touchend fire twice on Android 4.2 WebView → double clicks | Exact-duplicate touches (identifier + timestamp + position) while tracking are swallowed. |
| [#227](https://github.com/ftlabs/fastclick/issues/227) / [#36](https://github.com/ftlabs/fastclick/issues/36) | Tapping to stop a momentum scroll fires a click (iOS suppresses it natively) | Document scroll offset is recorded at touchstart; if the finger never moved but the page scrolled > 5px, the click is cancelled. |
| [#268](https://github.com/ftlabs/fastclick/issues/268) | iOS select dropdowns open-and-close on fast taps | On iOS, selects are focused but no synthetic click is sent; the native click goes through unprevented (VoiceOver behaviour from #226 kept intact). Mitigates the double-activation; fully moot on iOS 9.3+ optimized pages where FastClick no longer attaches. |
| [#251](https://github.com/ftlabs/fastclick/issues/251) | BlackBerry version check crashed (`null[1]`) and compared versions as strings | Null-guarded match + numeric comparison for BlackBerry 10.3+ detection. |

### Changed / improved

* **Passive `touchmove`**: registered with `{passive: true}` where supported (FastClick never prevents default inside it) — less scroll jank. `touchstart`/`touchend` stay non-passive because they do call `preventDefault()`.
* **Modern event synthesis**: `sendClick()` prefers the standard `MouseEvent` constructor over the deprecated `document.createEvent`/`initMouseEvent` (fallback retained).
* **`destroy()` is now lossless**: removes the onclick relay listener and restores the original `layer.onclick` (previously it leaked the relay and left `onclick` null forever).
* **Robust class checks**: `needsclick`/`needsfocus` use `classList` when available (SVG elements expose `className` as an object, breaking the old regex test).
* **Loadable anywhere**: the module no longer throws when `navigator`/`window` are missing (Node.js, workers, SSR); `notNeeded()` returns true without a window.
* **ESM build**: `lib/fastclick.mjs` plus package `exports`/`module` fields for bundlers and Node ESM. CJS/AMD/script-tag behaviour is unchanged.
* **Build**: the Makefile no longer depends on the retired Closure Compiler REST API; `make build` / `npm run build` use terser locally.
* **Tests**: first automated suite in project history — `tests/node/` (node:test + jsdom, 42 tests) simulating iOS/Android/BlackBerry/desktop UAs and synthetic touches; original manual HTML fixtures kept.
* **Defensive hardening** (found during pre-publish review): UA token matching uses `indexOf(...) >= 0` (tokens at UA start now match); `-ms-touch-action: manipulation` is respected like its unprefixed counterpart (IE10 double-tap-zoom opt-out); `onClick` guards a missing `event.target`; `onTouchStart` guards a missing `window.getSelection()`; the Android-2 hijack hack guards a missing `Event`; `sendClick` guards a missing `document`; on iOS 4 selects no longer receive a synthetic click (same rationale as #268); tap-delay comparisons require a non-negative delta so a clock-domain flip can never suppress taps permanently; passive-listener detection is cached and removes its probe listener correctly; `lastClickTime` starts at -Infinity so the first tap is never swallowed on zero-based clocks.
* **Packaging hygiene**: removed the dead `bower.json`/`component.json` manifests; added a GitHub Actions workflow running the test suite and build; package metadata points at this revived repository.
* **Docs**: options (`touchBoundary`, `tapDelay`, `tapTimeout`, new `forceActive`) documented in README.

### Behaviour changes to be aware of

* `focus()` no longer calls `setSelectionRange` on non-text-like inputs (fixes #358). On iOS this means inputs like `range`/`color` no longer get caret placement — they never supported it anyway.
* On iOS, tapping a `<select>` no longer synthesises a click (fixes #268); the native click path is used instead.
* A tap during document momentum scrolling (> 5px drift) is cancelled instead of firing a click (#227/#36).
* `attach(null)`/`attach(undefined)`/`attach(nonElement)` now throw a descriptive `TypeError` instead of crashing later with an opaque message (#371).
* FastClick auto-disables on iOS ≥ 9.3 with optimized viewports (#450/#514). Use `forceActive: true` to keep the old always-attach behaviour.

### Preserved behaviours (regression-tested)

#15 (desktop Chrome), #18 (iOS keyboard Go-button fake submit), #23 (identifier reuse after alerts), #36 (phantom double-tap throttle), #111 (pinch-zoom multi-touch), #159 (Android select mousedown).

## 1.0.6 and earlier

See the upstream repository history (ftlabs/fastclick).