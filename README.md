# FastClick #

FastClick is a simple, easy-to-use library for eliminating the 300ms delay between a physical tap and the firing of a `click` event on mobile browsers. The aim is to make your application feel less laggy and more responsive while avoiding any interference with your current logic.

FastClick is developed by [FT Labs](http://labs.ft.com/), part of the Financial Times.

> **Community-revived build (v1.2.0).** The upstream [ftlabs/fastclick](https://github.com/ftlabs/fastclick) repository was archived in 2021 and has been unmaintained since. This repository keeps the original MIT-licensed codebase and API, fixes 20+ long-standing issues (see [CHANGELOG.md](CHANGELOG.md)), auto-disables itself on modern iOS where the tap delay no longer exists, adds an ESM build and TypeScript types, and ships an automated Node test suite (52 tests). It is **not** an official FT release.

*Note (corrected, issue #575): the 300ms touch delay only disappeared on pages with an optimized viewport (`width=device-width` or `user-scalable=no`). Pages without one still carry the delay on most mobile browsers — that is exactly when FastClick still matters. Since v1.1.0 FastClick also disables itself automatically on iOS 9.3+ optimized pages, where the delay no longer exists.*

[Explication en français](http://maxime.sh/2013/02/supprimer-le-lag-des-clics-sur-mobile-avec-fastclick/).

[日本語で説明](https://developer.mozilla.org/ja/docs/Mozilla/Firefox_OS/Apps/Tips_and_techniques#Make_events_immediate)。

## Why does the delay exist? ##

According to [Google](https://developers.google.com/mobile/articles/fast_buttons):

> ...mobile browsers will wait approximately 300ms from the time that you tap the button to fire the click event. The reason for this is that the browser is waiting to see if you are actually performing a double tap.

## Compatibility ##

The library has been deployed as part of the [FT Web App](http://app.ft.com/) and is tried and tested on the following mobile browsers:

* Mobile Safari on iOS 3 and upwards
* Chrome on iOS 5 and upwards
* Chrome on Android (ICS)
* Opera Mobile 11.5 and upwards
* Android Browser since Android 2
* PlayBook OS 1 and upwards

## When it isn't needed ##

FastClick doesn't attach any listeners on desktop browsers.

Chrome 32+ on Android with `width=device-width` in the [viewport meta tag](https://developer.mozilla.org/en-US/docs/Mobile/Viewport_meta_tag) doesn't have a 300ms delay, therefore listeners aren't attached.

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

Same goes for Chrome on Android (all versions) with `user-scalable=no` in the viewport meta tag. But be aware that `user-scalable=no` also disables pinch zooming, which may be an accessibility concern.

For IE11+, you can use `touch-action: manipulation;` to disable double-tap-to-zoom on certain elements (like links and buttons).  For IE10 use `-ms-touch-action: manipulation`.

## Usage ##

Include fastclick.js in your JavaScript bundle or add it to your HTML page like this:

```html
<script type='application/javascript' src='/path/to/fastclick.js'></script>
```

The script must be loaded prior to instantiating FastClick on any element of the page.

To instantiate FastClick on the `body`, which is the recommended method of use:

```js
if ('addEventListener' in document) {
	document.addEventListener('DOMContentLoaded', function() {
		FastClick.attach(document.body);
	}, false);
}
```

Or, if you're using jQuery:

```js
$(function() {
	FastClick.attach(document.body);
});
```

If you're using Browserify or another CommonJS-style module system, the `FastClick.attach` function will be returned when you call `require('fastclick-revived')`. As a result, the easiest way to use FastClick with these loaders is as follows:

```js
var attachFastClick = require('fastclick-revived');
attachFastClick(document.body);
```

### Minified ###

Run `make build` (or `npm run build`) to build a minified version with [terser](https://github.com/terser/terser). The minified file is saved to `build/fastclick.min.js`. (The original build used the Closure Compiler REST API, which has since been retired.)

Note: the pre-minified version is built using [our build service](http://origami.ft.com/docs/developer-guide/build-service/) which exposes the `FastClick` object through `Origami.fastclick` and will have the Browserify/CommonJS API (see above).

```js
var attachFastClick = Origami.fastclick;
attachFastClick(document.body);
```

### AMD ###

FastClick has AMD (Asynchronous Module Definition) support. This allows it to be lazy-loaded with an AMD loader, such as [RequireJS](http://requirejs.org/). Note that when using the AMD style require, the full `FastClick` object will be returned, _not_ `FastClick.attach`

```js
var FastClick = require('fastclick-revived');
FastClick.attach(document.body, options);
```

### Package managers ###

You can install FastClick using [Component](https://github.com/component/component), [npm](https://npmjs.org/package/fastclick) or [Bower](http://bower.io/).

For Ruby, there's a third-party gem called [fastclick-rails](http://rubygems.org/gems/fastclick-rails). For .NET there's a [NuGet package](http://nuget.org/packages/FastClick).

## Advanced ##

### Ignore certain elements with `needsclick` ###

Sometimes you need FastClick to ignore certain elements. You can do this easily by adding the `needsclick` class.
```html
<a class="needsclick">Ignored by FastClick</a>
```

#### Use case 1: non-synthetic click required ####

Internally, FastClick uses `document.createEvent` to fire a synthetic `click` event as soon as `touchend` is fired by the browser. It then suppresses the additional `click` event created by the browser after that. In some cases, the non-synthetic `click` event created by the browser is required, as described in the [triggering focus example](http://ftlabs.github.com/fastclick/examples/focus.html).

This is where the `needsclick` class comes in. Add the class to any element that requires a non-synthetic click.

#### Use case 2: Twitter Bootstrap 2.2.2 dropdowns ####

Another example of when to use the `needsclick` class is with dropdowns in Twitter Bootstrap 2.2.2. Bootstrap add its own `touchstart` listener for dropdowns, so you want to tell FastClick to ignore those. If you don't, touch devices will automatically close the dropdown as soon as it is clicked, because both FastClick and Bootstrap execute the synthetic click, one opens the dropdown, the second closes it immediately after.

```html
<a class="dropdown-toggle needsclick" data-toggle="dropdown">Dropdown</a>
```

## Examples ##

FastClick is designed to cope with many different browser oddities. Here are some examples to illustrate this:

* [basic use](http://ftlabs.github.com/fastclick/examples/layer.html) showing the increase in perceived responsiveness
* [triggering focus](http://ftlabs.github.com/fastclick/examples/focus.html) on an input element from a `click` handler
* [input element](http://ftlabs.github.com/fastclick/examples/input.html) which never receives clicks but gets fast focus

## Tests ##

This revival adds an automated test suite that runs on Node.js (≥ 18) with jsdom:

```sh
npm install
npm test        # node --test "tests/node/*.test.js" — 52 tests
```

The suite simulates iOS / Android / BlackBerry / desktop user agents and synthetic touch events, and covers every fix listed in [CHANGELOG.md](CHANGELOG.md). The original `tests/*.html` files are kept as manual on-device regression fixtures (see [tests/README.md](tests/README.md)).

## Options ##

`FastClick.attach(layer, options)` accepts:

| Option | Default | Description |
| --- | --- | --- |
| `touchBoundary` | `10` | Touchmove distance (px) beyond which a click is cancelled |
| `tapDelay` | `200` | Minimum gap between taps for phantom-click prevention |
| `tapTimeout` | `700` | Maximum duration of a tap |
| `forceActive` | `false` | Attach listeners even where `FastClick.notNeeded()` reports them unnecessary |
| `simulateMouseEvents` | `false` | Dispatch `mousedown`/`mouseup` around the synthetic click, for frameworks and webviews that listen for mouse events (issues #588, #589). Note: on Android selects the synthetic click is itself a `mousedown` |

## Module formats ##

* **Script tag / AMD / CommonJS**: `lib/fastclick.js` (unchanged UMD build).
* **ESM / bundlers**: `lib/fastclick.mjs` — the default export is `FastClick.attach`, the named export `FastClick` is the constructor.

## Bundlers & TypeScript ##

* **npm**: `npm install fastclick-revived` — the original `fastclick` name on npm is held by the FT package; this revived build is published under `fastclick-revived`.
* **webpack / Vite / Nuxt**: the package `exports` map routes `import 'fastclick-revived'` to the ESM build and `require('fastclick-revived')` to the UMD build; both work out of the box (issues #492, #607).
* **TypeScript**: `lib/fastclick.d.ts` ships with the package via the `types` condition (issue #584).
* **CDN**: `https://cdn.jsdelivr.net/gh/baoxiaohanly-cmd/fastclick-revived@v1.2.0/lib/fastclick.js` (unminified; build your own minified copy with `npm run build`).

## What's fixed in v1.2.0 ##

Second burn-down of the upstream backlog (see [CHANGELOG.md](CHANGELOG.md)):

* Console flooded with Chrome `[Intervention]` passive-listener warnings and silently-ignored `preventDefault()` on body-attached listeners (issue #574, 10 👍).
* Crashes on empty `targetTouches` (issue #508).
* Shadow DOM contents unclickable on iOS (issue #604).
* Broken caret/focus in contenteditable regions such as Draft.js (issues #408, #417, #476).
* Reset inputs that never reset (issue #376).
* `needsclick`/`needsfocus` now apply to whole subtrees (upstream PRs #403, #448).
* Horizontal scroll drift cancels taps (upstream PRs #320, #286).
* New `simulateMouseEvents` option for mouse-event listeners (issues #588, #589).
* TypeScript types shipped (issue #584).

## What's fixed in v1.1.0 ##

See [CHANGELOG.md](CHANGELOG.md) for the full issue-by-issue mapping. Highlights:

* `input[type=number]` no longer throws `InvalidStateError` on focus (upstream #358, the most-voted open issue).
* Clicks and keyboards work again after iOS 11.3-style webview resumes with negative `event.timeStamp` (#549, #548).
* FastClick now disables itself automatically on iOS 9.3+ with an optimized viewport, where Apple removed the tap delay (#450, #514).
* No more `null is not an object` crashes when a bad layer is passed (#371), and calling the constructor without `new` works (#150).
* Duplicate touch events from Android WebViews no longer produce double clicks (#71).
* Taps that merely stop a momentum scroll no longer fire clicks (#227, #36).
* `destroy()` now removes every listener and restores the original `onclick`.

## Credits and collaboration ##

FastClick is maintained by [Rowan Beentje](http://twitter.com/rowanbeentje), [Matthew Caruana Galizia](http://twitter.com/mcaruanagalizia) and [Matthew Andrews](http://twitter.com/andrewsmatt) at [FT Labs](http://labs.ft.com). All open source code released by FT Labs is licenced under the MIT licence. We welcome comments, feedback and suggestions.  Please feel free to raise an issue or pull request.
