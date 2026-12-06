'use strict';

/**
 * Shared test harness for the Node test suite.
 *
 * The UMD build reads `navigator`, `window`, `document`, `Event` and `Node`
 * from the global scope (both at load time and inside handlers), so each
 * environment installs jsdom-backed globals before requiring a fresh copy of
 * the library. Callers must run assertions immediately after loading, before
 * loading another environment (node --test runs files in separate processes
 * and tests within a file sequentially).
 */

const { JSDOM } = require('jsdom');
const path = require('path');

const LIB_PATH = path.resolve(__dirname, '..', '..', 'lib', 'fastclick.js');

const UAS = {
	iOS16: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
	iOS12: 'Mozilla/5.0 (iPhone; CPU iPhone OS 12_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.4 Mobile/15E148 Safari/604.1',
	iOS93: 'Mozilla/5.0 (iPhone; CPU iPhone OS 9_3 like Mac OS X) AppleWebKit/601.1.46 (KHTML, like Gecko) Version/9.0 Mobile/13E233 Safari/601.1',
	iOS92: 'Mozilla/5.0 (iPhone; CPU iPhone OS 9_2 like Mac OS X) AppleWebKit/601.1.46 (KHTML, like Gecko) Version/9.0 Mobile/13C75 Safari/601.1',
	androidWebView: 'Mozilla/5.0 (Linux; U; Android 4.2.1; en-us; Nexus 4 Build/JOP40D) AppleWebKit/535.19 (KHTML, like Gecko) Version/4.0 Mobile Safari/535.19',
	chromeDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
	bb10: 'Mozilla/5.0 (BB10; Touch) AppleWebKit/537.35+ (KHTML, like Gecko) Version/10.10.1.1924 Mobile Safari/537.35+',
	bb10NoVersion: 'Mozilla/5.0 (BB10; Touch) AppleWebKit/537.35+ (KHTML, like Gecko) Mobile Safari/537.35+'
};

let touchIdCounter = 0;

/** Unique-per-call touch identifier, mimicking real iOS behaviour. */
function nextTouchId() {
	return ++touchIdCounter;
}

/**
 * Build an isolated jsdom environment with a given user agent and load a
 * fresh copy of the library against it.
 *
 * @param {string} ua User agent string to simulate
 * @param {Object} [opts]
 * @param {boolean} [opts.touch=false→true] Define window.ontouchstart (touch support)
 * @param {string} [opts.viewport] Viewport meta content to inject
 */
function loadFastClick(ua, opts) {
	opts = opts || {};

	const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
		url: 'https://example.com/',
		pretendToBeVisual: true
	});
	const { window } = dom;

	Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true });

	// jsdom defines ontouchstart natively (as null), so simulating a
	// non-touch desktop requires explicitly setting it to undefined.
	Object.defineProperty(window, 'ontouchstart', {
		value: opts.touch === false ? undefined : null,
		configurable: true,
		writable: true
	});

	if (opts.viewport) {
		const meta = window.document.createElement('meta');
		meta.setAttribute('name', 'viewport');
		meta.setAttribute('content', opts.viewport);
		window.document.head.appendChild(meta);
	}

	// Globals the UMD build reads.
	global.window = window;
	global.document = window.document;
	Object.defineProperty(global, 'navigator', {
		value: window.navigator, configurable: true, writable: true
	});
	global.MouseEvent = window.MouseEvent;
	global.Event = window.Event;
	global.Node = window.Node;

	// Fresh module instance per environment (device flags are captured at load time).
	delete require.cache[LIB_PATH];
	const mod = require(LIB_PATH);

	return {
		attach: mod,               // module.exports === FastClick.attach
		FastClick: mod.FastClick,  // the constructor
		window: window,
		document: window.document,
		dom: dom
	};
}

/** Mock Touch object with sensible defaults. */
function mockTouch(overrides) {
	return Object.assign({
		identifier: nextTouchId(),
		pageX: 10,
		pageY: 10,
		screenX: 100,
		screenY: 100,
		clientX: 10,
		clientY: 10
	}, overrides || {});
}

/** Mock touch/mouse Event with preventDefault tracking. */
function mockTouchEvent(target, overrides) {
	overrides = overrides || {};
	const touch = overrides.touch || mockTouch();
	return {
		type: overrides.type || 'touchstart',
		// 'in' check so tests can pass an explicit undefined/null timeStamp through
		timeStamp: ('timeStamp' in overrides) ? overrides.timeStamp : 1000,
		target: target,
		targetTouches: overrides.multi
			? [touch, mockTouch({ pageX: 60, pageY: 60 })]
			: [touch],
		changedTouches: [touch],
		defaultPrevented: false,
		preventDefault: function () { this.defaultPrevented = true; },
		stopPropagation: function () { this.propagationStopped = true; },
		stopImmediatePropagation: function () { this.immediatePropagationStopped = true; }
	};
}

/**
 * Run a complete tap (touchstart + touchend) through a FastClick instance.
 * Returns both mock events so callers can assert on preventDefault state.
 */
function tap(fc, target, overrides) {
	overrides = overrides || {};
	const startTs = overrides.startTs !== undefined ? overrides.startTs : 1000;
	const endTs = overrides.endTs !== undefined ? overrides.endTs : startTs + 50;
	const touch = overrides.touch || mockTouch();
	const startEv = mockTouchEvent(target, Object.assign({}, overrides, {
		type: 'touchstart', touch: touch, timeStamp: startTs
	}));
	const endEv = mockTouchEvent(target, Object.assign({}, overrides, {
		type: 'touchend', touch: touch, timeStamp: endTs
	}));
	fc.onTouchStart(startEv);
	fc.onTouchEnd(endEv);
	return { startEv: startEv, endEv: endEv };
}

module.exports = {
	LIB_PATH: LIB_PATH,
	UAS: UAS,
	loadFastClick: loadFastClick,
	mockTouch: mockTouch,
	mockTouchEvent: mockTouchEvent,
	tap: tap,
	nextTouchId: nextTouchId
};