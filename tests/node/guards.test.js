'use strict';

// Strict mode on purpose: proves the constructor works when invoked without
// `new` — in strict mode `this` would otherwise be undefined and property
// assignment would throw "Cannot set property 'trackingClick' of undefined"
// (upstream issue #150).

const test = require('node:test');
const assert = require('node:assert');
const { loadFastClick, UAS } = require('./helpers');

const env = loadFastClick(UAS.iOS16);

function makeLayer() {
	const layer = env.document.createElement('div');
	env.document.body.appendChild(layer);
	return layer;
}

test('constructor works when called without new (issue #150)', () => {
	const layer = makeLayer();
	const fc = env.FastClick(layer); // eslint-disable-line new-cap
	assert.ok(fc instanceof env.FastClick);
	assert.strictEqual(fc.layer, layer);
	assert.strictEqual(fc.trackingClick, false);
});

test('attach(null) throws a descriptive TypeError (issue #371)', () => {
	assert.throws(function () { env.attach(null); }, TypeError);
	assert.throws(function () { env.attach(null); }, /requires a DOM element/);
});

test('attach(undefined) throws a descriptive TypeError', () => {
	assert.throws(function () { env.attach(undefined); }, /requires a DOM element/);
});

test('attach(plain object without addEventListener) throws', () => {
	assert.throws(function () { env.attach({}); }, /requires a DOM element/);
});

test('attaching to document no longer crashes (issue #371)', () => {
	assert.doesNotThrow(function () { env.attach(env.document); });
});

test('onClick tolerates event targets without a .type property', () => {
	const fc = env.attach(makeLayer());
	assert.doesNotThrow(function () { fc.onClick({ target: env.document, detail: 1 }); });
	assert.doesNotThrow(function () { fc.onClick({ target: null, detail: 1 }); });
});

test('fake submit clicks from the iOS keyboard Go button are allowed through (issue #18)', () => {
	const fc = env.attach(makeLayer());
	const submit = env.document.createElement('input');
	submit.type = 'submit';
	assert.strictEqual(fc.onClick({ target: submit, detail: 0 }), true);
});

test('onTouchCancel resets tracking state', () => {
	const fc = env.attach(makeLayer());
	fc.trackingClick = true;
	fc.targetElement = fc.layer;
	fc.onTouchCancel();
	assert.strictEqual(fc.trackingClick, false);
	assert.strictEqual(fc.targetElement, null);
	assert.strictEqual(fc.lastTouchKey, null);
});