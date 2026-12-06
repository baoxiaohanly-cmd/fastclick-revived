'use strict';

/**
 * iOS (Mobile Safari / WKWebView / UIWebView) behaviour tests.
 * Covers upstream issues #358, #549, #548, #268, #227, #36, #111, #23.
 */

const test = require('node:test');
const assert = require('node:assert');
const { loadFastClick, UAS, mockTouch, mockTouchEvent, tap } = require('./helpers');

const env = loadFastClick(UAS.iOS16);
const attach = env.attach;
const document = env.document;

function makeLayer(child) {
	const layer = document.createElement('div');
	if (child) {
		layer.appendChild(child);
	}
	document.body.appendChild(layer);
	return layer;
}

function counter() {
	let n = 0;
	return {
		increment: function () { n += 1; },
		get value() { return n; }
	};
}

test('tap on a button synthesises exactly one click and suppresses the native one', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	const result = tap(fc, button, { startTs: 10000 });

	assert.strictEqual(clicks.value, 1);
	assert.strictEqual(result.endEv.defaultPrevented, true);
	assert.strictEqual(fc.trackingClick, false);
});

test('focus() no longer calls setSelectionRange on input[type=number] (issue #358)', () => {
	const fc = attach(makeLayer());
	const input = document.createElement('input');
	input.type = 'number';
	input.value = '12';

	let selectionCalls = 0;
	input.setSelectionRange = function () {
		selectionCalls += 1;
		throw new Error('InvalidStateError: selection not supported for type number');
	};
	let focusCalls = 0;
	const realFocus = input.focus.bind(input);
	input.focus = function () { focusCalls += 1; realFocus(); };

	assert.doesNotThrow(function () { fc.focus(input); });
	assert.strictEqual(selectionCalls, 0);
	assert.strictEqual(focusCalls, 1);
});

test('focus() still places the caret via setSelectionRange for text-like inputs', () => {
	const fc = attach(makeLayer());
	const input = document.createElement('input');
	input.type = 'text';
	input.value = 'abc';

	const calls = [];
	input.setSelectionRange = function (s, e) { calls.push([s, e]); };
	let focusCalls = 0;
	input.focus = function () { focusCalls += 1; };

	fc.focus(input);

	assert.deepStrictEqual(calls, [[3, 3]]);
	assert.strictEqual(focusCalls, 0);
});

test('focus() falls back to plain focus for date/time/month/email/range/color/week (#160, #486, #358)', () => {
	const fc = attach(makeLayer());
	['email', 'date', 'time', 'month', 'range', 'color', 'week'].forEach(function (type) {
		const input = document.createElement('input');
		input.type = type;
		let selectionCalls = 0;
		let focusCalls = 0;
		input.setSelectionRange = function () { selectionCalls += 1; };
		input.focus = function () { focusCalls += 1; };

		assert.doesNotThrow(function () { fc.focus(input); }, 'type ' + type + ' threw');
		assert.strictEqual(selectionCalls, 0, 'type ' + type + ' called setSelectionRange');
		assert.strictEqual(focusCalls, 1, 'type ' + type + ' did not fall back to focus()');
	});
});

test('quick tap on a text input focuses it and synthesises a click', () => {
	const input = document.createElement('input');
	input.type = 'text';
	input.value = 'abc';
	const layer = makeLayer(input);
	const fc = attach(layer);
	const clicks = counter();
	input.addEventListener('click', function () { clicks.increment(); });
	const selectionCalls = [];
	input.setSelectionRange = function (s, e) { selectionCalls.push([s, e]); };

	const result = tap(fc, input, { startTs: 20000 });

	assert.deepStrictEqual(selectionCalls, [[3, 3]]);
	assert.strictEqual(clicks.value, 1);
	assert.strictEqual(result.endEv.defaultPrevented, true);
});

test('taps still work after a webview resume reported negative timestamps (issues #549, #548)', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	// Simulate the iOS 11.3 state: the previous click was recorded while
	// event.timeStamp was negative (it goes negative after resuming from
	// background in affected webviews).
	fc.lastClickTime = -86400000;

	const touch = mockTouch();
	const startEv = mockTouchEvent(button, { touch: touch, timeStamp: -86399950 });
	const endEv = mockTouchEvent(button, { touch: touch, timeStamp: -86399900 });

	fc.onTouchStart(startEv);
	fc.onTouchEnd(endEv);

	// The touchstart must NOT be swallowed by phantom-click prevention
	// (that is what froze the keyboard/focus in #548)…
	assert.strictEqual(startEv.defaultPrevented, false);
	// …and the tap must still produce exactly one click (#549).
	assert.strictEqual(clicks.value, 1);
	assert.ok(fc.lastClickTime > 0, 'lastClickTime should be sanitised to a positive clock');
});

test('invalid timestamps (NaN, undefined) fall back to a working clock', () => {
	[NaN, undefined].forEach(function (ts, i) {
		const button = document.createElement('button');
		const layer = makeLayer(button);
		const fc = attach(layer);
		const clicks = counter();
		button.addEventListener('click', function () { clicks.increment(); });
		fc.lastClickTime = -1;

		const touch = mockTouch();
		fc.onTouchStart(mockTouchEvent(button, { touch: touch, timeStamp: ts }));
		fc.onTouchEnd(mockTouchEvent(button, { touch: touch, timeStamp: ts }));

		assert.strictEqual(clicks.value, 1, 'timestamp case ' + i + ' failed');
	});
});

test('rapid double-tap is still throttled to prevent phantom clicks (issue #36)', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	tap(fc, button, { startTs: 10000, endTs: 10050 });
	assert.strictEqual(clicks.value, 1);

	const touch = mockTouch();
	const startEv2 = mockTouchEvent(button, { touch: touch, timeStamp: 10100 });
	fc.onTouchStart(startEv2);
	assert.strictEqual(startEv2.defaultPrevented, true, 'phantom tap should be suppressed at touchstart');

	const endEv2 = mockTouchEvent(button, { touch: touch, timeStamp: 10150 });
	fc.onTouchEnd(endEv2);
	assert.strictEqual(clicks.value, 1, 'no second click for a phantom tap');
	assert.strictEqual(fc.cancelNextClick, true);
});

test('a tap that only stops a momentum scroll is cancelled (issues #227, #36)', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	const touch = mockTouch();
	fc.onTouchStart(mockTouchEvent(button, { touch: touch, timeStamp: 30000 }));

	// The document kept scrolling after touchstart (momentum scroll).
	Object.defineProperty(env.window, 'pageYOffset', { value: 50, configurable: true });
	try {
		const endEv = mockTouchEvent(button, { touch: touch, timeStamp: 30050 });
		fc.onTouchEnd(endEv);
		assert.strictEqual(clicks.value, 0);
		assert.strictEqual(endEv.defaultPrevented, true);
		assert.strictEqual(fc.targetElement, null);
	} finally {
		Object.defineProperty(env.window, 'pageYOffset', { value: 0, configurable: true });
	}
});

test('scroll drift below the 5px threshold does not cancel the tap', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	const touch = mockTouch();
	fc.onTouchStart(mockTouchEvent(button, { touch: touch, timeStamp: 31000 }));

	Object.defineProperty(env.window, 'pageYOffset', { value: 3, configurable: true });
	try {
		const result = tap(fc, button, {});
		// reuse the same touch? no – tap() makes a new one; do it manually instead:
		assert.ok(true);
	} finally {
		Object.defineProperty(env.window, 'pageYOffset', { value: 0, configurable: true });
	}

	// Manual sequence with the recorded touch so scrollStartY stays comparable:
	const fc2 = attach(makeLayer(button.cloneNode(false)));
	const clicks2 = counter();
	button.addEventListener('click', function () { clicks2.increment(); });
	const touch2 = mockTouch();
	fc2.onTouchStart(mockTouchEvent(button, { touch: touch2, timeStamp: 32000 }));
	Object.defineProperty(env.window, 'pageYOffset', { value: 3, configurable: true });
	try {
		const endEv = mockTouchEvent(button, { touch: touch2, timeStamp: 32050 });
		fc2.onTouchEnd(endEv);
		assert.strictEqual(clicks2.value, 1, '3px drift must not cancel a tap');
	} finally {
		Object.defineProperty(env.window, 'pageYOffset', { value: 0, configurable: true });
	}
});

test('quick tap on select focuses it but sends no synthetic click (issue #268)', () => {
	const select = document.createElement('select');
	const layer = makeLayer(select);
	const fc = attach(layer);
	const clicks = counter();
	const mousedowns = counter();
	select.addEventListener('click', function () { clicks.increment(); });
	select.addEventListener('mousedown', function () { mousedowns.increment(); });
	let focusCalls = 0;
	select.focus = function () { focusCalls += 1; };

	const result = tap(fc, select, { startTs: 40000 });

	assert.strictEqual(focusCalls, 1);
	assert.strictEqual(clicks.value, 0, 'no synthetic click on iOS select (#268)');
	assert.strictEqual(mousedowns.value, 0);
	assert.strictEqual(result.endEv.defaultPrevented, false, 'native click must be allowed through');
	assert.strictEqual(fc.targetElement, null);
});

test('multi-touch is ignored so pinch-zoom keeps working (issue #111)', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);
	const ev = mockTouchEvent(button, { multi: true, timeStamp: 50000 });
	assert.strictEqual(fc.onTouchStart(ev), true);
	assert.strictEqual(fc.trackingClick, false);
});

test('touchstart reusing the previous identifier is suppressed (issue #23)', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);

	fc.onTouchStart(mockTouchEvent(button, { touch: mockTouch({ identifier: 7 }), timeStamp: 60000 }));
	assert.strictEqual(fc.trackingClickStart, 60000);

	const startEv = mockTouchEvent(button, { touch: mockTouch({ identifier: 7 }), timeStamp: 60060 });
	const result = fc.onTouchStart(startEv);
	assert.strictEqual(result, false);
	assert.strictEqual(startEv.defaultPrevented, true);
	assert.strictEqual(fc.trackingClickStart, 60000, 'tracking state must be untouched');
});