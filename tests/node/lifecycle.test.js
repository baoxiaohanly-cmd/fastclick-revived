'use strict';

/**
 * Lifecycle, packaging and performance-wiring tests:
 * destroy() symmetry, passive touchmove registration, CJS/AMD/ESM exports.
 */

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('node:url');
const { loadFastClick, UAS, LIB_PATH } = require('./helpers');

const env = loadFastClick(UAS.iOS16);

function makeLayer() {
	const layer = env.document.createElement('div');
	env.document.body.appendChild(layer);
	return layer;
}

test('destroy() removes every listener and restores the original onclick', () => {
	const layer = makeLayer();

	let handlerCalls = 0;
	const handler = function () { handlerCalls += 1; };
	layer.onclick = handler;

	let added = 0;
	let removed = 0;
	const origAdd = layer.addEventListener;
	const origRemove = layer.removeEventListener;
	layer.addEventListener = function (t, f, o) { added += 1; return origAdd.call(this, t, f, o); };
	layer.removeEventListener = function (t, f, o) { removed += 1; return origRemove.call(this, t, f, o); };

	const fc = env.attach(layer);
	assert.strictEqual(layer.onclick, null, 'onclick should be hijacked while active');

	layer.dispatchEvent(new env.window.MouseEvent('click', { bubbles: true, cancelable: true }));
	assert.strictEqual(handlerCalls, 1, 'onclick relay should fire while FastClick is active');

	fc.destroy();
	assert.strictEqual(layer.onclick, handler, 'onclick should be restored by destroy()');
	assert.strictEqual(removed, added, 'every added listener should be removed');

	layer.dispatchEvent(new env.window.MouseEvent('click', { bubbles: true, cancelable: true }));
	assert.strictEqual(handlerCalls, 2, 'restored onclick should fire after destroy()');
});

test('destroy() is safe to call twice and without a preceding onclick', () => {
	const fc = env.attach(makeLayer());
	assert.doesNotThrow(function () {
		fc.destroy();
		fc.destroy();
	});
});

test('touch listeners carry explicit passive flags (perf + issue #574 fix)', () => {
	const layer = makeLayer();
	const optionsByType = {};
	const origAdd = layer.addEventListener;
	layer.addEventListener = function (t, f, o) {
		optionsByType[t] = o;
		return origAdd.call(this, t, f, o);
	};

	env.attach(layer);

	assert.deepStrictEqual(optionsByType['touchmove'], { passive: true },
		'touchmove never calls preventDefault and must be passive');
	assert.deepStrictEqual(optionsByType['touchstart'], { passive: false },
		'touchstart calls preventDefault and must not be treated as passive by default (issue #574)');
	assert.deepStrictEqual(optionsByType['touchend'], { passive: false },
		'touchend calls preventDefault and must not be treated as passive by default (issue #574)');
	assert.deepStrictEqual(optionsByType['touchcancel'], { passive: false },
		'touchcancel shares the explicit non-passive registration');
	assert.strictEqual(optionsByType['click'], true,
		'click listener stays in capture phase');
});

test('module exports are backwards compatible (CommonJS)', () => {
	const mod = require(LIB_PATH);
	assert.strictEqual(typeof mod, 'function', 'module.exports should be FastClick.attach');
	assert.strictEqual(mod, mod.FastClick.attach);
	assert.strictEqual(typeof mod.FastClick, 'function');
	assert.strictEqual(mod.FastClick.version, '1.2.0');
	assert.strictEqual(mod, env.attach, 'same instance as the test environment load');
});

test('ESM wrapper exposes default and named exports', async () => {
	const url = pathToFileURL(path.resolve(__dirname, '..', '..', 'lib', 'fastclick.mjs')).href;
	const esm = await import(url);
	const mod = require(LIB_PATH);
	assert.strictEqual(esm.default, mod, 'ESM default export should be FastClick.attach');
	assert.strictEqual(esm.FastClick, mod.FastClick, 'ESM named export should be the constructor');
});