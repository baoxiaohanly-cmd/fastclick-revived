'use strict';

/**
 * FastClick.notNeeded() platform-detection tests across user agents.
 * Covers upstream issues #450, #514 (iOS 9.3+ fast tap), #251 (BlackBerry),
 * #371 (layer without .style), #15 (desktop Chrome), plus forceActive.
 *
 * Each test loads its own jsdom environment immediately before asserting,
 * because the library captures the user agent at load time.
 */

const test = require('node:test');
const assert = require('node:assert');
const { loadFastClick, UAS } = require('./helpers');

function countAdds(layer) {
	let added = 0;
	const origAdd = layer.addEventListener;
	layer.addEventListener = function (type, fn, opts) {
		added += 1;
		return origAdd.call(this, type, fn, opts);
	};
	return { get value() { return added; } };
}

test('iOS 9.3+ with an optimized viewport does not need FastClick (issues #450, #514)', () => {
	const env = loadFastClick(UAS.iOS93, { viewport: 'width=device-width, initial-scale=1' });
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), true);

	const layer = env.document.createElement('div');
	const counter = countAdds(layer);
	env.attach(layer);
	assert.strictEqual(counter.value, 0, 'no listeners should be attached');
});

test('user-scalable=no also qualifies on iOS 9.3+', () => {
	const env = loadFastClick(UAS.iOS93, { viewport: 'width=device-width, user-scalable=no' });
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), true);
});

test('iOS 9.2 still needs FastClick even with an optimized viewport', () => {
	const env = loadFastClick(UAS.iOS92, { viewport: 'width=device-width' });
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), false);
});

test('iOS 16 without a viewport meta still needs FastClick (page may be unoptimised)', () => {
	const env = loadFastClick(UAS.iOS16);
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), false);
});

test('iOS 12 with width=device-width does not need FastClick', () => {
	const env = loadFastClick(UAS.iOS12, { viewport: 'width=device-width' });
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), true);
});

test('BlackBerry 10.3+ with an optimized viewport does not need FastClick (issue #251)', () => {
	const env = loadFastClick(UAS.bb10, { viewport: 'width=device-width, user-scalable=no' });
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), true);
});

test('BlackBerry UA without a Version/ token does not crash (issue #251)', () => {
	const env = loadFastClick(UAS.bb10NoVersion);
	assert.doesNotThrow(function () { env.FastClick.notNeeded(env.document.body); });
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), false);
});

test('desktop Chrome never needs FastClick (issue #15)', () => {
	const env = loadFastClick(UAS.chromeDesktop);
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), true);
});

test('environments without touch support never need FastClick', () => {
	const env = loadFastClick(UAS.iOS16, { touch: false });
	assert.strictEqual(env.FastClick.notNeeded(env.document.body), true);
});

test('a layer without .style (e.g. document) does not crash notNeeded (issue #371)', () => {
	const env = loadFastClick(UAS.iOS16);
	assert.doesNotThrow(function () { env.FastClick.notNeeded(env.document); });
	assert.strictEqual(env.FastClick.notNeeded(env.document), false);
});

test('forceActive attaches listeners even where FastClick is not needed', () => {
	const env = loadFastClick(UAS.iOS93, { viewport: 'width=device-width' });
	const layer = env.document.createElement('div');
	const counter = countAdds(layer);
	env.attach(layer, { forceActive: true });
	assert.ok(counter.value > 0);
});