'use strict';

/**
 * Android behaviour tests (legacy Android WebView UA).
 * Covers upstream issues #71 (duplicate touch events), #159 (select mousedown),
 * plus the Android-specific listener wiring.
 */

const test = require('node:test');
const assert = require('node:assert');
const { loadFastClick, UAS, mockTouch, mockTouchEvent, tap } = require('./helpers');

const env = loadFastClick(UAS.androidWebView);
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

test('Android attaches mouse listeners for ghost-click prevention', () => {
	const layer = makeLayer();
	const types = [];
	const origAdd = layer.addEventListener;
	layer.addEventListener = function (type, fn, opts) {
		types.push(type);
		return origAdd.call(this, type, fn, opts);
	};

	attach(layer);

	['mouseover', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend', 'touchcancel']
		.forEach(function (type) {
			assert.ok(types.indexOf(type) !== -1, 'missing listener for ' + type);
		});
});

test('select receives a synthetic mousedown, not click (issue #159)', () => {
	const select = document.createElement('select');
	const layer = makeLayer(select);
	const fc = attach(layer);
	const clicks = counter();
	const mousedowns = counter();
	select.addEventListener('click', function () { clicks.increment(); });
	select.addEventListener('mousedown', function () { mousedowns.increment(); });

	const result = tap(fc, select, { startTs: 10000 });

	assert.strictEqual(mousedowns.value, 1);
	assert.strictEqual(clicks.value, 0);
	assert.strictEqual(result.endEv.defaultPrevented, true);
});

test('text input on Android focuses with plain focus() (no setSelectionRange)', () => {
	const input = document.createElement('input');
	input.type = 'text';
	input.value = 'abc';
	const layer = makeLayer(input);
	const fc = attach(layer);
	const clicks = counter();
	input.addEventListener('click', function () { clicks.increment(); });

	let selectionCalls = 0;
	let focusCalls = 0;
	input.setSelectionRange = function () { selectionCalls += 1; };
	const realFocus = input.focus.bind(input);
	input.focus = function () { focusCalls += 1; realFocus(); };

	const result = tap(fc, input, { startTs: 20000 });

	assert.strictEqual(selectionCalls, 0, 'setSelectionRange is an iOS-only path');
	assert.strictEqual(focusCalls, 1);
	assert.strictEqual(document.activeElement, input);
	assert.strictEqual(clicks.value, 1);
	assert.strictEqual(result.endEv.defaultPrevented, true);
});

test('duplicate touchstart/touchend from a WebView are swallowed (issue #71)', () => {
	const button = document.createElement('button');
	const layer = makeLayer(button);
	const fc = attach(layer);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	// Android WebViews report identifier 0 for every touch.
	const touch = mockTouch({ identifier: 0 });

	fc.onTouchStart(mockTouchEvent(button, { touch: touch, timeStamp: 5000 }));
	assert.strictEqual(fc.trackingClick, true);

	// Exact duplicate of the same touchstart (same identifier, timestamp, position)
	// must not reset the tracking state.
	fc.onTouchStart(mockTouchEvent(button, { touch: touch, timeStamp: 5000 }));
	assert.strictEqual(fc.trackingClickStart, 5000, 'duplicate must not reset tracking');

	fc.onTouchEnd(mockTouchEvent(button, { touch: touch, timeStamp: 5050 }));
	assert.strictEqual(clicks.value, 1, 'duplicate events must produce exactly one click');

	// A genuinely new tap still works.
	tap(fc, button, { startTs: 6000, endTs: 6050 });
	assert.strictEqual(clicks.value, 2);
	assert.strictEqual(fc.trackingClickStart, 0, 'tracking reset after tap completed');
});