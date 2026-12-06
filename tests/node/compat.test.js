'use strict';

/**
 * v1.2.0 compatibility batch: ancestor needsclick/needsfocus trees, shadow DOM
 * target resolution, empty targetTouches guard, contenteditable passthrough,
 * horizontal scroll cancel, reset buttons, simulateMouseEvents, SVG taps.
 */

const test = require('node:test');
const assert = require('node:assert');
const { loadFastClick, UAS, mockTouch, mockTouchEvent, tap } = require('./helpers');

const env = loadFastClick(UAS.androidWebView);

function counter() {
	return {
		value: 0,
		increment: function () { this.value += 1; }
	};
}

function makeLayer() {
	const layer = env.document.createElement('div');
	env.document.body.appendChild(layer);
	return layer;
}

test('needsclick on an ancestor makes the whole subtree native (upstream PRs #403, #448)', () => {
	const wrapper = env.document.createElement('div');
	wrapper.className = 'needsclick';
	const button = env.document.createElement('button');
	wrapper.appendChild(button);
	env.document.body.appendChild(wrapper);

	const fc = env.attach(env.document.body);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	const events = tap(fc, button, {});

	assert.strictEqual(clicks.value, 0, 'no synthetic click when an ancestor is needsclick');
	assert.strictEqual(events.endEv.defaultPrevented, false, 'native click must pass through');
});

test('needsfocus on an ancestor routes the tap to focus (upstream PR #403)', () => {
	const wrapper = env.document.createElement('div');
	wrapper.className = 'needsfocus';
	const child = env.document.createElement('div');
	wrapper.appendChild(child);
	env.document.body.appendChild(wrapper);

	const fc = env.attach(env.document.body);
	const clicks = counter();
	child.addEventListener('click', function () { clicks.increment(); });
	let focused = 0;
	child.focus = function () { focused += 1; };

	const events = tap(fc, child, {});

	assert.strictEqual(focused, 1, 'ancestor needsfocus should focus the tapped element');
	assert.strictEqual(clicks.value, 1, 'focus path still synthesises its click');
	assert.strictEqual(events.endEv.defaultPrevented, true, 'focus path suppresses the native click');
});

test('onTouchStart survives an empty targetTouches list (issue #508)', () => {
	const button = env.document.createElement('button');
	makeLayer().appendChild(button);
	const fc = env.attach(env.document.body);

	const startEv = mockTouchEvent(button, {});
	startEv.targetTouches = [];

	assert.doesNotThrow(function () {
		fc.onTouchStart(startEv);
	});
	assert.strictEqual(fc.trackingClick, false, 'no tracking started without a touch');
});

test('touch events resolve through shadow DOM via composedPath (issue #604)', () => {
	const host = env.document.createElement('div');
	const inner = env.document.createElement('button');
	env.document.body.appendChild(host);

	const fc = env.attach(env.document.body);
	const clicks = counter();
	inner.addEventListener('click', function () { clicks.increment(); });

	function pathEvent(target, type) {
		const ev = mockTouchEvent(target, { type: type });
		ev.composedPath = function () { return [inner]; };
		return ev;
	}

	fc.onTouchStart(pathEvent(host, 'touchstart'));
	fc.onTouchEnd(pathEvent(host, 'touchend'));

	assert.strictEqual(clicks.value, 1, 'synthetic click must reach the inner element');
	assert.strictEqual(fc.targetElement, inner, 'tracking target should be the inner element');
});

test('contenteditable regions get native focus and real clicks (issues #408, #417, #476)', () => {
	const editor = env.document.createElement('div');
	editor.setAttribute('contenteditable', 'true');
	env.document.body.appendChild(editor);

	const fc = env.attach(env.document.body);
	const clicks = counter();
	editor.addEventListener('click', function () { clicks.increment(); });
	let focused = 0;
	editor.focus = function () { focused += 1; };

	const events = tap(fc, editor, {});

	assert.strictEqual(focused, 1, 'contenteditable should be focused');
	assert.strictEqual(clicks.value, 0, 'no synthetic click on contenteditable');
	assert.strictEqual(events.endEv.defaultPrevented, false, 'the real click must pass through');
});

test('horizontal scroll drift cancels the tap (upstream PRs #320, #286)', () => {
	const button = env.document.createElement('button');
	makeLayer().appendChild(button);
	const fc = env.attach(env.document.body);
	const clicks = counter();
	button.addEventListener('click', function () { clicks.increment(); });

	const touch = mockTouch();
	fc.onTouchStart(mockTouchEvent(button, { touch: touch, timeStamp: 41000 }));

	Object.defineProperty(env.window, 'pageXOffset', { value: 40, configurable: true });
	try {
		const endEv = mockTouchEvent(button, { type: 'touchend', touch: touch, timeStamp: 41050 });
		fc.onTouchEnd(endEv);
		assert.strictEqual(clicks.value, 0, 'horizontal drift must cancel the synthetic click');
		assert.strictEqual(endEv.defaultPrevented, true, 'cancelled tap prevents the native click');
	} finally {
		Object.defineProperty(env.window, 'pageXOffset', { value: 0, configurable: true });
	}
});

test('reset inputs behave like submit buttons (issue #376)', () => {
	const reset = env.document.createElement('input');
	reset.type = 'reset';
	makeLayer().appendChild(reset);

	const fc = env.attach(env.document.body);
	const clicks = counter();
	reset.addEventListener('click', function () { clicks.increment(); });
	let focused = 0;
	reset.focus = function () { focused += 1; };

	tap(fc, reset, {});

	assert.strictEqual(focused, 0, 'reset inputs must not be focused');
	assert.strictEqual(clicks.value, 1, 'reset taps synthesise a click');
});

test('simulateMouseEvents replays mousedown/mouseup/click in order (issues #588, #589; PR #308)', () => {
	const button = env.document.createElement('button');
	makeLayer().appendChild(button);
	const fc = env.attach(env.document.body, { simulateMouseEvents: true });

	const seq = [];
	button.addEventListener('mousedown', function () { seq.push('mousedown'); });
	button.addEventListener('mouseup', function () { seq.push('mouseup'); });
	button.addEventListener('click', function () { seq.push('click'); });

	tap(fc, button, {});

	assert.deepStrictEqual(seq, ['mousedown', 'mouseup', 'click']);
});

test('mouse events are not simulated by default', () => {
	const button = env.document.createElement('button');
	makeLayer().appendChild(button);
	const fc = env.attach(env.document.body);

	const seq = [];
	button.addEventListener('mousedown', function () { seq.push('mousedown'); });
	button.addEventListener('mouseup', function () { seq.push('mouseup'); });
	button.addEventListener('click', function () { seq.push('click'); });

	tap(fc, button, {});

	assert.deepStrictEqual(seq, ['click']);
});

test('taps on SVG elements synthesise a click (issue #387; upstream PRs #195, #452)', () => {
	const svg = env.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	const rect = env.document.createElementNS('http://www.w3.org/2000/svg', 'rect');
	svg.appendChild(rect);
	env.document.body.appendChild(svg);

	const fc = env.attach(env.document.body);
	const clicks = counter();
	rect.addEventListener('click', function () { clicks.increment(); });

	tap(fc, rect, {});

	assert.strictEqual(clicks.value, 1, 'SVG elements receive the synthetic click');
});