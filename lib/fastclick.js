;(function () {
	'use strict';

	/**
	 * @preserve FastClick: polyfill to remove click delays on browsers with touch UIs.
	 *
	 * Community-revived builds (v1.1.0, v1.2.0): bug fixes for long-standing
	 * upstream issues (#358, #549, #548, #450, #514, #371, #150, #71, #227, #36,
	 * #268, #251, #574, #508, #604, #408, #417, #476, #376, #588, #589, #387),
	 * passive touch listeners, modern event synthesis, ESM build, TypeScript
	 * types and a Node test suite. See CHANGELOG.md for the full issue-to-fix
	 * mapping.
	 *
	 * @codingstandard ftlabs-jsv2
	 * @copyright The Financial Times Limited [All Rights Reserved]
	 * @license MIT License (see LICENSE)
	 */

	/*jslint browser:true, node:true*/
	/*global define, Event, Node*/


	/**
	 * User agent string, read defensively so this module can be loaded in any
	 * JavaScript environment (Node.js, workers, SSR) without throwing.
	 *
	 * @type string
	 */
	var userAgent = (typeof navigator !== 'undefined' && navigator.userAgent) || '';


	/**
	 * Windows Phone 8.1 fakes user agent string to look like Android and iPhone.
	 *
	 * @type boolean
	 */
	var deviceIsWindowsPhone = userAgent.indexOf('Windows Phone') >= 0;


	/**
	 * Android requires exceptions.
	 *
	 * @type boolean
	 */
	var deviceIsAndroid = userAgent.indexOf('Android') >= 0 && !deviceIsWindowsPhone;


	/**
	 * iOS requires exceptions.
	 *
	 * @type boolean
	 */
	var deviceIsIOS = /iP(ad|hone|od)/.test(userAgent) && !deviceIsWindowsPhone;


	/**
	 * iOS 4 requires an exception for select elements.
	 *
	 * @type boolean
	 */
	var deviceIsIOS4 = deviceIsIOS && (/OS 4_\d(_\d)?/).test(userAgent);


	/**
	 * iOS 6.0-7.* requires the target element to be manually derived
	 *
	 * @type boolean
	 */
	var deviceIsIOSWithBadTarget = deviceIsIOS && (/OS [6-7]_\d/).test(userAgent);


	/**
	 * BlackBerry requires exceptions.
	 *
	 * @type boolean
	 */
	var deviceIsBlackBerry10 = userAgent.indexOf('BB10') >= 0;


	/**
	 * Parsed iOS version (major/minor), cached. Used to skip attaching on
	 * iOS 9.3+, which removed the tap delay for optimized viewports (#450, #514).
	 *
	 * @returns {{major: number, minor: number}}
	 */
	var iosVersionCache;
	function getIosVersion() {
		if (iosVersionCache === undefined) {
			var match = /OS (\d+)[_.](\d+)/.exec(userAgent);
			iosVersionCache = match ? { major: +match[1], minor: +match[2] } : { major: 0, minor: 0 };
		}
		return iosVersionCache;
	}


	/**
	 * Current time in milliseconds, consistent with event.timeStamp semantics
	 * (ms since time origin) where possible. Fallback clock for environments
	 * without performance.now().
	 *
	 * @returns {number}
	 */
	function nowMs() {
		if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
			return performance.now();
		}
		return +new Date();
	}


	/**
	 * Sanitised event timestamp.
	 *
	 * iOS 11.3 webviews can report negative or otherwise invalid event.timeStamp
	 * values after resuming from the background, which permanently broke the
	 * tap-delay comparisons and made clicks/focus stop working (issues #549, #548).
	 * Invalid values fall back to a monotonic clock so all comparisons stay sane.
	 *
	 * @param {Event} event
	 * @returns {number}
	 */
	function eventTimeStamp(event) {
		var ts = event.timeStamp;
		return (typeof ts === 'number' && isFinite(ts) && ts >= 0) ? ts : nowMs();
	}


	/**
	 * Current vertical document scroll offset.
	 *
	 * @returns {number}
	 */
	function getScrollY() {
		if (typeof window !== 'undefined' && typeof window.pageYOffset === 'number') {
			return window.pageYOffset;
		}
		var doc = typeof document !== 'undefined' ? document : null;
		if (!doc) {
			return 0;
		}
		return (doc.documentElement && doc.documentElement.scrollTop) ||
			(doc.body && doc.body.scrollTop) || 0;
	}


	/**
	 * Current horizontal document scroll offset.
	 *
	 * @returns {number}
	 */
	function getScrollX() {
		if (typeof window !== 'undefined' && typeof window.pageXOffset === 'number') {
			return window.pageXOffset;
		}
		var doc = typeof document !== 'undefined' ? document : null;
		if (!doc) {
			return 0;
		}
		return (doc.documentElement && doc.documentElement.scrollLeft) ||
			(doc.body && doc.body.scrollLeft) || 0;
	}


	/**
	 * Resolve the real target of an event, looking through shadow DOM
	 * boundaries when the browser supports composedPath (issue #604): touch
	 * events are retargeted to the shadow host, so without this FastClick would
	 * send clicks to the host instead of the inner element.
	 *
	 * @param {Event} event
	 * @returns {EventTarget}
	 */
	function resolveEventTarget(event) {
		if (event && typeof event.composedPath === 'function') {
			var path = event.composedPath();
			if (path && path.length) {
				return path[0];
			}
		}
		return event ? event.target : null;
	}


	/**
	 * Cross-type class list check. SVG elements expose className as an
	 * SVGAnimatedString object rather than a string, so classList is preferred
	 * when available.
	 *
	 * @param {Element} element
	 * @param {string} className
	 * @returns {boolean}
	 */
	function hasClass(element, className) {
		// Walk up the tree so `needsclick`/`needsfocus` can be applied to a whole
		// subtree (upstream PRs #403, #448): a wrapper marked needsclick makes
		// every descendant behave natively.
		var node = element;
		while (node && node.nodeType === 1) {
			if (node.classList && node.classList.contains) {
				if (node.classList.contains(className)) {
					return true;
				}
			} else if (new RegExp('\\b' + className + '\\b').test(String(node.className || ''))) {
				return true;
			}
			node = node.parentNode;
		}
		return false;
	}


	/**
	 * contenteditable detection with an attribute fallback for old browsers
	 * (issues #408, #417).
	 *
	 * @param {Element} element
	 * @returns {boolean}
	 */
	function isContentEditable(element) {
		if (!element || element.nodeType !== 1) {
			return false;
		}
		if (typeof element.isContentEditable === 'boolean') {
			return element.isContentEditable;
		}
		var attr = element.getAttribute && element.getAttribute('contenteditable');
		return attr !== null && attr !== undefined && attr !== 'false';
	}


	/**
	 * Feature-detect passive event listener support (cached after first check).
	 * Only touchmove is registered passively: FastClick never calls preventDefault()
	 * inside it, while touchstart/touchend do and therefore cannot be passive.
	 *
	 * @returns {boolean}
	 */
	var passiveSupport;

	function supportsPassiveListeners() {
		if (passiveSupport !== undefined) {
			return passiveSupport;
		}
		passiveSupport = false;
		try {
			if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
				return false;
			}
			var options = Object.defineProperty({}, 'passive', {
				get: function () {
					passiveSupport = true;
					return false;
				}
			});
			// One shared no-op reference so the probe listener is actually removed
			// (two separate anonymous functions would never match on removal).
			var noop = function () {};
			window.addEventListener('__fastClickPassiveSupportCheck__', noop, options);
			window.removeEventListener('__fastClickPassiveSupportCheck__', noop, options);
		} catch (e) { /* detection failed – assume not supported */ }
		return passiveSupport;
	}


	/**
	 * Input types whose value supports text selection, and therefore
	 * setSelectionRange(). Every other type — number, range, color, date, time,
	 * month, email, week, … — throws InvalidStateError or otherwise misbehaves
	 * when setSelectionRange is called on it (issues #358, #160, #486).
	 *
	 * @type Object
	 */
	var SELECTION_SUPPORTING_INPUT_TYPES = {
		text: true,
		search: true,
		url: true,
		tel: true,
		password: true
	};


	/**
	 * Instantiate fast-clicking listeners on the specified layer.
	 *
	 * @constructor
	 * @param {Element} layer The layer to listen on
	 * @param {Object} [options={}] The options to override the defaults
	 * @param {number} [options.touchBoundary=10] Touchmove boundary beyond which a click is cancelled
	 * @param {number} [options.tapDelay=200] Minimum time between taps for phantom-click prevention
	 * @param {number} [options.tapTimeout=700] Maximum duration of a tap
	 * @param {boolean} [options.forceActive=false] Attach listeners even where FastClick.notNeeded() says they are unneeded
	 */
	function FastClick(layer, options) {

		// Allow being called without `new`: in strict mode `this` would otherwise be
		// undefined and property assignment would throw "Cannot set property
		// 'trackingClick' of undefined" (issue #150).
		if (!(this instanceof FastClick)) {
			return new FastClick(layer, options);
		}

		var oldOnClick;

		options = options || {};

		// Validate the layer early with an actionable message instead of crashing
		// deep inside notNeeded() with "null is not an object" (issue #371).
		if (!layer || typeof layer.addEventListener !== 'function') {
			throw new TypeError(
				'FastClick.attach() requires a DOM element such as document.body, got ' +
				String(layer) + '.'
			);
		}

		/**
		 * Whether a click is currently being tracked.
		 *
		 * @type boolean
		 */
		this.trackingClick = false;


		/**
		 * Timestamp for when click tracking started.
		 *
		 * @type number
		 */
		this.trackingClickStart = 0;


		/**
		 * The element being tracked for a click.
		 *
		 * @type EventTarget
		 */
		this.targetElement = null;


		/**
		 * X-coordinate of touch start event.
		 *
		 * @type number
		 */
		this.touchStartX = 0;


		/**
		 * Y-coordinate of touch start event.
		 *
		 * @type number
		 */
		this.touchStartY = 0;


		/**
		 * ID of the last touch, retrieved from Touch.identifier.
		 *
		 * @type number
		 */
		this.lastTouchIdentifier = 0;


		/**
		 * Identity key of the touch currently being tracked, used to swallow
		 * duplicate touchstart/touchend events fired by some Android WebViews
		 * for a single physical tap (issue #71).
		 *
		 * @type string|null
		 */
		this.lastTouchKey = null;


		/**
		 * Timestamp of the last completed click, for phantom-click prevention.
		 * Starts at -Infinity so the very first tap is never suppressed, even on
		 * pathological clocks that report timeStamp 0.
		 *
		 * @type number
		 */
		this.lastClickTime = -Infinity;


		/**
		 * Document scroll offset recorded at touchstart, used to cancel clicks
		 * that only stop a momentum scroll (issues #227, #36).
		 *
		 * @type number
		 */
		this.scrollStartY = 0;
		this.scrollStartX = 0;


		/**
		 * Touchmove boundary, beyond which a click will be cancelled.
		 *
		 * @type number
		 */
		this.touchBoundary = options.touchBoundary || 10;


		/**
		 * The FastClick layer.
		 *
		 * @type Element
		 */
		this.layer = layer;

		/**
		 * The minimum time between tap(touchstart and touchend) events
		 *
		 * @type number
		 */
		this.tapDelay = options.tapDelay || 200;

		/**
		 * The maximum time for a tap
		 *
		 * @type number
		 */
		this.tapTimeout = options.tapTimeout || 700;

		/**
		 * When true, mousedown/mouseup are dispatched around the synthetic click
		 * so frameworks and webviews that listen for mouse events keep working
		 * (issues #588, #589; upstream PR #308). Off by default: some pages treat
		 * any extra mouse event as a duplicate interaction.
		 *
		 * @type boolean
		 */
		this.simulateMouseEvents = !!options.simulateMouseEvents;

		if (!options.forceActive && FastClick.notNeeded(layer)) {
			return;
		}

		// Some old versions of Android don't have Function.prototype.bind
		function bind(method, context) {
			return function () { return method.apply(context, arguments); };
		}


		var methods = ['onMouse', 'onClick', 'onTouchStart', 'onTouchMove', 'onTouchEnd', 'onTouchCancel'];
		var context = this;
		for (var i = 0, l = methods.length; i < l; i++) {
			context[methods[i]] = bind(context[methods[i]], context);
		}

		// Set up event handlers as required
		if (deviceIsAndroid) {
			layer.addEventListener('mouseover', this.onMouse, true);
			layer.addEventListener('mousedown', this.onMouse, true);
			layer.addEventListener('mouseup', this.onMouse, true);
		}

		// Chrome treats touchstart/touchmove listeners on window/document/body as
		// passive by default: preventDefault() inside them is silently ignored and
		// the console floods with "[Intervention]" warnings (issue #574). FastClick's
		// default layer is document.body, so touchstart/touchend must opt out with
		// an explicit {passive: false} wherever option bags are supported.
		var touchOptions = supportsPassiveListeners() ? { passive: false } : false;

		layer.addEventListener('click', this.onClick, true);
		layer.addEventListener('touchstart', this.onTouchStart, touchOptions);
		// touchmove never calls preventDefault(), so register it passively where
		// supported to avoid scroll jank (performance optimisation).
		layer.addEventListener('touchmove', this.onTouchMove, supportsPassiveListeners() ? { passive: true } : false);
		layer.addEventListener('touchend', this.onTouchEnd, touchOptions);
		layer.addEventListener('touchcancel', this.onTouchCancel, touchOptions);

		// Hack is required for browsers that don't support Event#stopImmediatePropagation (e.g. Android 2)
		// which is how FastClick normally stops click events bubbling to callbacks registered on the FastClick
		// layer when they are cancelled.
		if (typeof Event !== 'undefined' && Event.prototype && !Event.prototype.stopImmediatePropagation) {
			layer.removeEventListener = function (type, callback, capture) {
				var rmv = Node.prototype.removeEventListener;
				if (type === 'click') {
					rmv.call(layer, type, callback.hijacked || callback, capture);
				} else {
					rmv.call(layer, type, callback, capture);
				}
			};

			layer.addEventListener = function (type, callback, capture) {
				var adv = Node.prototype.addEventListener;
				if (type === 'click') {
					adv.call(layer, type, callback.hijacked || (callback.hijacked = function (event) {
						if (!event.propagationStopped) {
							callback(event);
						}
					}), capture);
				} else {
					adv.call(layer, type, callback, capture);
				}
			};
		}

		// If a handler is already declared in the element's onclick attribute, it will be fired before
		// FastClick's onClick handler. Fix this by pulling out the user-defined handler function and
		// adding it as listener. The reference is kept so destroy() can remove the relay
		// listener and restore the original onclick handler.
		if (typeof layer.onclick === 'function') {

			// Android browser on at least 3.2 requires a new reference to the function in layer.onclick
			// - the old one won't work if passed to addEventListener directly.
			oldOnClick = layer.onclick;
			this._savedOnClick = oldOnClick;
			this._onClickRelay = function (event) {
				oldOnClick(event);
			};
			layer.addEventListener('click', this._onClickRelay, false);
			layer.onclick = null;
		}
	}


	/**
	 * Determine whether a given element requires a native click.
	 *
	 * @param {EventTarget|Element} target Target DOM element
	 * @returns {boolean} Returns true if the element needs a native click
	 */
	FastClick.prototype.needsClick = function (target) {
		switch (target.nodeName.toLowerCase()) {

		// Don't send a synthetic click to disabled inputs (issue #62)
		case 'button':
		case 'select':
		case 'textarea':
			if (target.disabled) {
				return true;
			}

			break;
		case 'input':

			// File inputs need real clicks on iOS 6 due to a browser bug (issue #68)
			if ((deviceIsIOS && target.type === 'file') || target.disabled) {
				return true;
			}

			break;
		case 'label':
		case 'iframe': // iOS8 homescreen apps can prevent events bubbling into frames
		case 'video':
			return true;
		}

		return hasClass(target, 'needsclick');
	};


	/**
	 * Determine whether a given element requires a call to focus to simulate click into element.
	 *
	 * @param {EventTarget|Element} target Target DOM element
	 * @returns {boolean} Returns true if the element requires a call to focus to simulate native click.
	 */
	FastClick.prototype.needsFocus = function (target) {
		switch (target.nodeName.toLowerCase()) {
		case 'textarea':
			return true;
		case 'select':
			return !deviceIsAndroid;
		case 'input':
			switch (target.type) {
			case 'button':
			case 'checkbox':
			case 'file':
			case 'image':
			case 'radio':
			case 'submit':
			// Reset inputs are controls, not text fields: focusing them breaks
			// the form-reset action (issue #376).
			case 'reset':
				return false;
			}

			// No point in attempting to focus disabled inputs
			return !target.disabled && !target.readOnly;
		default:
			return hasClass(target, 'needsfocus');
		}
	};


	/**
	 * Send a click event to the specified element.
	 *
	 * @param {EventTarget|Element} targetElement
	 * @param {Event} event
	 */
	FastClick.prototype.sendClick = function (targetElement, event) {
		var clickEvent, touch;

		// On some Android devices activeElement needs to be blurred otherwise the synthetic click will have no effect (#24)
		if (typeof document !== 'undefined' && document.activeElement && document.activeElement !== targetElement) {
			document.activeElement.blur();
		}

		touch = event.changedTouches[0];

		if (this.simulateMouseEvents) {
			// Native taps deliver mousedown → mouseup → click; replay that
			// sequence so mouse-event listeners keep working (issues #588,
			// #589; upstream PR #308).
			targetElement.dispatchEvent(this.makeMouseEvent(touch, 'mousedown'));
			targetElement.dispatchEvent(this.makeMouseEvent(touch, 'mouseup'));
		}

		clickEvent = this.makeMouseEvent(touch, this.determineEventType(targetElement));
		targetElement.dispatchEvent(clickEvent);
	};


	/**
	 * Build a mouse event with coordinates taken from a touch, marked as
	 * touch-forwarded so FastClick's own mouse listeners let it through.
	 *
	 * @param {Touch} touch
	 * @param {string} type Event type ('mousedown', 'mouseup', 'click', …)
	 * @returns {MouseEvent}
	 */
	FastClick.prototype.makeMouseEvent = function (touch, type) {
		var mouseEvent;

		// Prefer the standard MouseEvent constructor; document.createEvent +
		// initMouseEvent is deprecated and missing in some environments.
		if (typeof window !== 'undefined' && typeof window.MouseEvent === 'function') {
			mouseEvent = new window.MouseEvent(type, {
				bubbles: true,
				cancelable: true,
				view: window,
				detail: 1,
				screenX: touch.screenX,
				screenY: touch.screenY,
				clientX: touch.clientX,
				clientY: touch.clientY,
				metaKey: false,
				border: 0,
				shiftKey: false,
				altKey: false,
				ctrlKey: false,
				isRightClick: false
			});
		} else {
			mouseEvent = document.createEvent('MouseEvents');
			mouseEvent.initMouseEvent(type, true, true, window, 1, touch.screenX, touch.screenY, touch.clientX, touch.clientY, false, false, false, false, 0, null);
		}
		mouseEvent.forwardedTouchEvent = true;
		return mouseEvent;
	};

	FastClick.prototype.determineEventType = function (targetElement) {

		// Issue #159: Android Chrome Select Box does not open with a synthetic click event
		if (deviceIsAndroid && targetElement.tagName.toLowerCase() === 'select') {
			return 'mousedown';
		}

		return 'click';
	};


	/**
	 * @param {EventTarget|Element} targetElement
	 */
	FastClick.prototype.focus = function (targetElement) {
		var length;

		// Issue #358: setSelectionRange() is only valid for a handful of input types.
		// Calling it on input[type=number] throws InvalidStateError; date/time/month/
		// email and friends misbehave too (issues #160, #486). Use an explicit allowlist
		// of selection-supporting types plus the textarea special case (caret-at-end),
		// with focus() as a catch-all fallback.
		if (deviceIsIOS && targetElement.setSelectionRange &&
				(SELECTION_SUPPORTING_INPUT_TYPES[targetElement.type] ||
					targetElement.tagName === 'TEXTAREA')) {
			length = targetElement.value.length;
			try {
				targetElement.setSelectionRange(length, length);
			} catch (e) {
				// Browser threw anyway – plain focus still gets the keyboard up.
				targetElement.focus();
			}
		} else {
			targetElement.focus();
		}
	};


	/**
	 * Check whether the given target element is a child of a scrollable layer and if so, set a flag on it.
	 *
	 * @param {EventTarget|Element} targetElement
	 */
	FastClick.prototype.updateScrollParent = function (targetElement) {
		var scrollParent, parentElement;

		scrollParent = targetElement.fastClickScrollParent;

		// Attempt to discover whether the target element is contained within a scrollable layer. Re-check if the
		// target element was moved to another parent.
		if (!scrollParent || !scrollParent.contains(targetElement)) {
			parentElement = targetElement;
			do {
				if (parentElement.scrollHeight > parentElement.offsetHeight) {
					scrollParent = parentElement;
					targetElement.fastClickScrollParent = parentElement;
					break;
				}

				parentElement = parentElement.parentElement;
			} while (parentElement);
		}

		// Always update the scroll top tracker if possible.
		if (scrollParent) {
			scrollParent.fastClickLastScrollTop = scrollParent.scrollTop;
		}
	};


	/**
	 * @param {EventTarget} targetElement
	 * @returns {Element|EventTarget}
	 */
	FastClick.prototype.getTargetElementFromEventTarget = function (eventTarget) {

		// On some older browsers (notably Safari on iOS 4.1 - see issue #56) the event target may be a text node.
		if (eventTarget.nodeType === Node.TEXT_NODE) {
			return eventTarget.parentNode;
		}

		return eventTarget;
	};


	/**
	 * On touch start, record the position and scroll offset.
	 *
	 * @param {Event} event
	 * @returns {boolean}
	 */
	FastClick.prototype.onTouchStart = function (event) {
		var targetElement, touch, selection, ts, touchKey, tapDelta;

		// Ignore multiple touches, otherwise pinch-to-zoom is prevented if both fingers are on the FastClick element (issue #111).
		if (event.targetTouches.length > 1) {
			return true;
		}

		targetElement = this.getTargetElementFromEventTarget(resolveEventTarget(event));
		touch = event.targetTouches[0];

		// targetTouches can be empty when a browser replays or reorders touch
		// events; bail out instead of throwing on touch.identifier (issue #508).
		if (!touch) {
			return true;
		}

		ts = eventTimeStamp(event);

		// Some Android WebViews deliver touchstart (and touchend) twice for a single
		// physical tap, or redeliver the whole pair, causing double clicks (issue
		// #71). An exact repeat of the previous touch key (identifier + timestamp +
		// position; genuine taps always differ in at least the timestamp) is
		// swallowed, whether or not tracking is still active.
		touchKey = touch.identifier + ':' + ts + ':' + touch.pageX + ':' + touch.pageY;
		if (this.lastTouchKey === touchKey) {
			return true;
		}
		this.lastTouchKey = touchKey;

		if (deviceIsIOS) {

			// Only trusted events will deselect text on iOS (issue #49)
			selection = window.getSelection();
			if (selection && selection.rangeCount && !selection.isCollapsed) {
				return true;
			}

			if (!deviceIsIOS4) {

				// Weird things happen on iOS when an alert or confirm dialog is opened from a click event callback (issue #23):
				// when the user next taps anywhere else on the page, new touchstart and touchend events are dispatched
				// with the same identifier as the touch event that previously triggered the click that triggered the alert.
				// Sadly, there is an issue on iOS 4 that causes some normal touch events to have the same identifier as an
				// immediately preceeding touch event (issue #52), so this fix is unavailable on that platform.
				// Issue 120: touch.identifier is 0 when Chrome dev tools 'Emulate touch events' is set with an iOS device UA string,
				// which causes all touch events to be ignored. As this block only applies to iOS, and iOS identifiers are always long,
				// random integers, it's safe to to continue if the identifier is 0 here.
				if (touch.identifier && touch.identifier === this.lastTouchIdentifier) {
					event.preventDefault();
					return false;
				}

				this.lastTouchIdentifier = touch.identifier;

				// If the target element is a child of a scrollable layer (using -webkit-overflow-scrolling: touch) and:
				// 1) the user does a fling scroll on the scrollable layer
				// 2) the user stops the fling scroll with another tap
				// then the event.target of the last 'touchend' event will be the element that was under the user's finger
				// when the fling scroll was started, causing FastClick to send a click event to that layer - unless a check
				// is made to ensure that a parent layer was not scrolled before sending a synthetic click (issue #42).
				this.updateScrollParent(targetElement);
			}
		}

		this.trackingClick = true;
		this.trackingClickStart = ts;
		this.targetElement = targetElement;

		this.touchStartX = touch.pageX;
		this.touchStartY = touch.pageY;

		// Remember where the document is scrolled to, so a touchend on an
		// unmoved finger can be recognised as "stopping a momentum scroll"
		// rather than a tap (issues #227, #36).
		this.scrollStartY = getScrollY();
		this.scrollStartX = getScrollX();

		// Prevent phantom clicks on fast double-tap (issue #36). The delta >= 0
		// guard also immunises against clock-domain flips (timestamps going
		// negative or jumping domains after a webview resume, #549): a backwards
		// jump can never suppress taps permanently.
		tapDelta = ts - this.lastClickTime;
		if (tapDelta >= 0 && tapDelta < this.tapDelay) {
			event.preventDefault();
		}

		return true;
	};


	/**
	 * Based on a touchmove event object, check whether the touch has moved past a boundary since it started.
	 *
	 * @param {Event} event
	 * @returns {boolean}
	 */
	FastClick.prototype.touchHasMoved = function (event) {
		var touch = event.changedTouches[0], boundary = this.touchBoundary;

		if (Math.abs(touch.pageX - this.touchStartX) > boundary || Math.abs(touch.pageY - this.touchStartY) > boundary) {
			return true;
		}

		return false;
	};


	/**
	 * Update the last position.
	 *
	 * @param {Event} event
	 * @returns {boolean}
	 */
	FastClick.prototype.onTouchMove = function (event) {
		if (!this.trackingClick) {
			return true;
		}

		// If the touch has moved, cancel the click tracking
		if (this.targetElement !== this.getTargetElementFromEventTarget(resolveEventTarget(event)) || this.touchHasMoved(event)) {
			this.trackingClick = false;
			this.targetElement = null;
		}

		return true;
	};


	/**
	 * Attempt to find the labelled control for the given label element.
	 *
	 * @param {EventTarget|HTMLLabelElement} labelElement
	 * @returns {Element|null}
	 */
	FastClick.prototype.findControl = function (labelElement) {

		// Fast path for newer browsers supporting the HTML5 control attribute
		if (labelElement.control !== undefined) {
			return labelElement.control;
		}

		// All browsers under test that support touch events also support the HTML5 htmlFor attribute
		if (labelElement.htmlFor) {
			return document.getElementById(labelElement.htmlFor);
		}

		// If no for attribute exists, attempt to retrieve the first labellable descendant element
		// the list of which is defined here: http://www.w3.org/TR/html5/forms.html#category-label
		return labelElement.querySelector('button, input:not([type=hidden]), keygen, meter, output, progress, select, textarea');
	};


	/**
	 * On touch end, determine whether to send a click event at once.
	 *
	 * @param {Event} event
	 * @returns {boolean}
	 */
	FastClick.prototype.onTouchEnd = function (event) {
		var forElement, trackingClickStart, targetTagName, scrollParent, touch, tapDelta, targetElement = this.targetElement;

		if (!this.trackingClick) {
			return true;
		}

		var ts = eventTimeStamp(event);

		// Prevent phantom clicks on fast double-tap (issue #36); see onTouchStart
		// for the delta >= 0 clock-flip guard.
		tapDelta = ts - this.lastClickTime;
		if (tapDelta >= 0 && tapDelta < this.tapDelay) {
			this.cancelNextClick = true;
			return true;
		}

		if ((ts - this.trackingClickStart) > this.tapTimeout) {
			return true;
		}

		// Reset to prevent wrong click cancel on input (issue #156).
		this.cancelNextClick = false;

		this.lastClickTime = ts;

		trackingClickStart = this.trackingClickStart;
		this.trackingClick = false;
		this.trackingClickStart = 0;

		// On some iOS devices, the targetElement supplied with the event is invalid if the layer
		// is performing a transition or scroll, and has to be re-detected manually. Note that
		// for this to function correctly, it must be called *after* the event target is checked!
		// See issue #57; also filed as rdar://13048589 .
		if (deviceIsIOSWithBadTarget) {
			touch = event.changedTouches[0];

			// In certain cases arguments of elementFromPoint can be negative, so prevent setting targetElement to null
			targetElement = document.elementFromPoint(touch.pageX - window.pageXOffset, touch.pageY - window.pageYOffset) || targetElement;
			targetElement.fastClickScrollParent = this.targetElement.fastClickScrollParent;
		}

		targetTagName = targetElement.tagName.toLowerCase();

		// A tap whose finger never moved but during which the document kept
		// scrolling is a momentum-scroll stop, not a tap: iOS itself would
		// suppress the click, so FastClick must not synthesise one either
		// (issues #227, #36). Horizontal drift counts too (upstream PRs #320,
		// #286). 5px absorbs sub-pixel/bounce noise.
		if (Math.abs(getScrollY() - this.scrollStartY) > 5 ||
				Math.abs(getScrollX() - this.scrollStartX) > 5) {
			this.targetElement = null;
			event.preventDefault();
			return false;
		}

		// contenteditable regions manage their own caret and selection; a
		// synthetic click there breaks focus/caret placement (issues #408,
		// #417, #476 – e.g. Draft.js), so focus natively and let the real
		// click through instead of synthesising one.
		if (isContentEditable(targetElement)) {
			this.focus(targetElement);
			this.targetElement = null;
			return false;
		}

		if (targetTagName === 'label') {
			forElement = this.findControl(targetElement);
			if (forElement) {
				this.focus(targetElement);
				if (deviceIsAndroid) {
					return false;
				}

				targetElement = forElement;
			}
		} else if (this.needsFocus(targetElement)) {

			// Case 1: If the touch started a while ago (best guess is 100ms based on tests for issue #36) then focus will be triggered anyway. Return early and unset the target element reference so that the subsequent click will be allowed through.
			// Case 2: Without this exception for input elements tapped when the document is contained in an iframe, then any inputted text won't be visible even though the value attribute is updated as the user types (issue #37).
			if ((ts - trackingClickStart) > 100 || (deviceIsIOS && window.top !== window && targetTagName === 'input')) {
				this.targetElement = null;
				return false;
			}

			this.focus(targetElement);

			// On iOS, selects open their native picker from the real click. Sending a
			// synthetic click on top of it makes the picker open and immediately close
			// on fast taps (issue #268), so skip synthesis and let the native event
			// through (which also keeps VoiceOver working, issue #226).
			if (deviceIsIOS && targetTagName === 'select') {
				this.targetElement = null;
				return false;
			}

			this.sendClick(targetElement, event);

			// Select elements need the event to go through on iOS 4, otherwise the selector menu won't open.
			// Also this breaks opening selects when VoiceOver is active on iOS6, iOS7 (and possibly others)
			if (!deviceIsIOS || targetTagName !== 'select') {
				this.targetElement = null;
				event.preventDefault();
			}

			return false;
		}

		if (deviceIsIOS && !deviceIsIOS4) {

			// Don't send a synthetic click event if the target element is contained within a parent layer that was scrolled
			// and this tap is being used to stop the scrolling (usually initiated by a fling - issue #42).
			scrollParent = targetElement.fastClickScrollParent;
			if (scrollParent && scrollParent.fastClickLastScrollTop !== scrollParent.scrollTop) {
				return true;
			}
		}

		// Prevent the actual click from going though - unless the target node is marked as requiring
		// real clicks or if it is in the allowlist in which case only non-programmatic clicks are permitted.
		if (!this.needsClick(targetElement)) {
			event.preventDefault();
			this.sendClick(targetElement, event);
		}

		return false;
	};


	/**
	 * On touch cancel, stop tracking the click.
	 *
	 * @returns {void}
	 */
	FastClick.prototype.onTouchCancel = function () {
		this.trackingClick = false;
		this.targetElement = null;
		this.lastTouchKey = null;
	};


	/**
	 * Determine mouse events which should be permitted.
	 *
	 * @param {Event} event
	 * @returns {boolean}
	 */
	FastClick.prototype.onMouse = function (event) {

		// If a target element was never set (because a touch event was never fired) allow the event
		if (!this.targetElement) {
			return true;
		}

		if (event.forwardedTouchEvent) {
			return true;
		}

		// Programmatically generated events targeting a specific element should be permitted
		if (!event.cancelable) {
			return true;
		}

		// Derive and check the target element to see whether the mouse event needs to be permitted;
		// unless explicitly enabled, prevent non-touch click events from triggering actions,
		// to prevent ghost/doubleclicks.
		if (!this.needsClick(this.targetElement) || this.cancelNextClick) {

			// Prevent any user-added listeners declared on FastClick element from being fired.
			if (event.stopImmediatePropagation) {
				event.stopImmediatePropagation();
			} else {

				// Part of the hack for browsers that don't support Event#stopImmediatePropagation (e.g. Android 2)
				event.propagationStopped = true;
			}

			// Cancel the event
			event.stopPropagation();
			event.preventDefault();

			return false;
		}

		// If the mouse event is permitted, return true for the action to go through.
		return true;
	};


	/**
	 * On actual clicks, determine whether this is a touch-generated click, a click action occurring
	 * naturally after a delay after a touch (which needs to be cancelled to avoid duplication), or
	 * an actual click which should be permitted.
	 *
	 * @param {Event} event
	 * @returns {boolean}
	 */
	FastClick.prototype.onClick = function (event) {
		var permitted;

		// It's possible for another FastClick-like library delivered with third-party code to fire a click event before FastClick does (issue #44). In that case, set the click-tracking flag back to false and return early. This will cause onTouchEnd to return early.
		if (this.trackingClick) {
			this.targetElement = null;
			this.trackingClick = false;
			return true;
		}

		// Very odd behaviour on iOS (issue #18): if a submit element is present inside a form and the user hits enter in the iOS simulator or clicks the Go button on the pop-up OS keyboard the a kind of 'fake' click event will be triggered with the submit-type input element as the target.
		if (event.target && event.target.type === 'submit' && event.detail === 0) {
			return true;
		}

		permitted = this.onMouse(event);

		// Only unset targetElement if the click is not permitted. This will ensure that the check for !targetElement in onMouse fails and the browser's click doesn't go through.
		if (!permitted) {
			this.targetElement = null;
		}

		// If clicks are permitted, return true for the action to go through.
		return permitted;
	};


	/**
	 * Remove all FastClick's event listeners.
	 *
	 * @returns {void}
	 */
	FastClick.prototype.destroy = function () {
		var layer = this.layer;

		if (deviceIsAndroid) {
			layer.removeEventListener('mouseover', this.onMouse, true);
			layer.removeEventListener('mousedown', this.onMouse, true);
			layer.removeEventListener('mouseup', this.onMouse, true);
		}

		layer.removeEventListener('click', this.onClick, true);
		layer.removeEventListener('touchstart', this.onTouchStart, false);
		layer.removeEventListener('touchmove', this.onTouchMove, false);
		layer.removeEventListener('touchend', this.onTouchEnd, false);
		layer.removeEventListener('touchcancel', this.onTouchCancel, false);

		// Fully restore the layer: drop the onclick relay listener and put the
		// original handler back (previously destroy() leaked the relay and left
		// layer.onclick permanently null).
		if (this._onClickRelay) {
			layer.removeEventListener('click', this._onClickRelay, false);
			this._onClickRelay = null;
		}
		if (this._savedOnClick) {
			layer.onclick = this._savedOnClick;
			this._savedOnClick = null;
		}

		this.trackingClick = false;
		this.targetElement = null;
		this.lastTouchKey = null;
	};


	/**
	 * Check whether FastClick is needed.
	 *
	 * @param {Element} layer The layer to listen on
	 */
	FastClick.notNeeded = function (layer) {
		var metaViewport;
		var chromeVersion;
		var blackberryVersion;
		var firefoxVersion;
		var iosVersion;
		var touchAction;

		// Environments without a window (Node.js, SSR, workers) never need FastClick.
		if (typeof window === 'undefined') {
			return true;
		}

		// Devices that don't support touch don't need FastClick
		if (typeof window.ontouchstart === 'undefined') {
			return true;
		}

		// Chrome version - zero for other browsers
		chromeVersion = +(/Chrome\/([0-9]+)/.exec(userAgent) || [, 0])[1];

		if (chromeVersion) {

			if (deviceIsAndroid) {
				metaViewport = document.querySelector('meta[name=viewport]');

				if (metaViewport) {
					// Chrome on Android with user-scalable="no" doesn't need FastClick (issue #89)
					if (metaViewport.content.indexOf('user-scalable=no') !== -1) {
						return true;
					}
					// Chrome 32 and above with width=device-width or less don't need FastClick
					if (chromeVersion > 31 && document.documentElement.scrollWidth <= window.outerWidth) {
						return true;
					}
				}

			// Chrome desktop doesn't need FastClick (issue #15)
			} else {
				return true;
			}
		}

		// iOS 9.3+ removed the 350ms double-tap-zoom wait for pages that declare an
		// optimized viewport (width=device-width or user-scalable=no), so attaching
		// is not just useless but a regression risk there (issues #450, #514).
		if (deviceIsIOS) {
			iosVersion = getIosVersion();
			if (iosVersion.major > 9 || (iosVersion.major === 9 && iosVersion.minor >= 3)) {
				metaViewport = document.querySelector('meta[name=viewport]');
				if (metaViewport && (
						/width\s*=\s*device-width/.test(metaViewport.content) ||
						metaViewport.content.indexOf('user-scalable=no') !== -1)) {
					return true;
				}
			}
		}

		if (deviceIsBlackBerry10) {
			// BlackBerry 10.3+ does not require FastClick (issue #251). The Version/
			// match can fail entirely (old code crashed on null[1]) and versions must
			// be compared numerically, not lexicographically.
			blackberryVersion = userAgent.match(/Version\/([0-9]+)\.([0-9]+)/);

			if (blackberryVersion && (+blackberryVersion[1] > 10 ||
					(+blackberryVersion[1] === 10 && +blackberryVersion[2] >= 3))) {
				metaViewport = document.querySelector('meta[name=viewport]');

				if (metaViewport) {
					// user-scalable=no eliminates click delay.
					if (metaViewport.content.indexOf('user-scalable=no') !== -1) {
						return true;
					}
					// width=device-width (or less than device-width) eliminates click delay.
					if (document.documentElement.scrollWidth <= window.outerWidth) {
						return true;
					}
				}
			}
		}

		// touch-action: none/manipulation disables double-tap-to-zoom and therefore
		// the tap delay (issue #97). Guarded for layers without .style, e.g. when
		// `document` is passed instead of an element (issue #371).
		touchAction = (layer && layer.style && (layer.style.touchAction || layer.style.msTouchAction)) || '';
		if (touchAction === 'none' || touchAction === 'manipulation') {
			return true;
		}

		// Firefox version - zero for other browsers
		firefoxVersion = +(/Firefox\/([0-9]+)/.exec(userAgent) || [, 0])[1];

		if (firefoxVersion >= 27) {
			// Firefox 27+ does not have tap delay if the content is not zoomable - https://bugzilla.mozilla.org/show_bug.cgi?id=922896

			metaViewport = document.querySelector('meta[name=viewport]');
			if (metaViewport && (metaViewport.content.indexOf('user-scalable=no') !== -1 || document.documentElement.scrollWidth <= window.outerWidth)) {
				return true;
			}
		}

		return false;
	};


	/**
	 * Factory method for creating a FastClick object
	 *
	 * @param {Element} layer The layer to listen on
	 * @param {Object} [options={}] The options to override the defaults
	 */
	FastClick.attach = function (layer, options) {
		return new FastClick(layer, options);
	};


	/**
	 * Version of this FastClick build.
	 *
	 * @type string
	 */
	FastClick.version = '1.2.0';


	if (typeof define === 'function' && typeof define.amd === 'object' && define.amd) {

		// AMD. Register as an anonymous module.
		define(function () {
			return FastClick;
		});
	} else if (typeof module !== 'undefined' && module.exports) {
		module.exports = FastClick.attach;
		module.exports.FastClick = FastClick;
	} else if (typeof window !== 'undefined') {
		window.FastClick = FastClick;
	} else if (typeof globalThis !== 'undefined') {
		globalThis.FastClick = FastClick;
	}
}());
