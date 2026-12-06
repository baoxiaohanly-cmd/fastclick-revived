// Type definitions for the community-revived fastclick build (v1.2.0).
// Upstream: https://github.com/ftlabs/fastclick (archived, MIT).
// Revived:  https://github.com/baoxiaohanly-cmd/fastclick-revived

export interface FastClickOptions {
	/** Minimum gap between taps in ms, for phantom-click prevention. Default 200. */
	tapDelay?: number;
	/** Maximum tap duration in ms. Default 700. */
	tapTimeout?: number;
	/** Touchmove distance in px that cancels a tap. Default 10. */
	touchBoundary?: number;
	/** Attach listeners even where FastClick.notNeeded() reports them unnecessary. Default false. */
	forceActive?: boolean;
	/** Dispatch mousedown/mouseup around the synthetic click. Default false. */
	simulateMouseEvents?: boolean;
}

/** The FastClick constructor (also exposed as the named export). */
export class FastClick {
	constructor(layer: EventTarget, options?: FastClickOptions);

	layer: EventTarget;
	trackingClick: boolean;
	trackingClickStart: number;
	targetElement: EventTarget | null;
	cancelNextClick: boolean;
	tapDelay: number;
	tapTimeout: number;
	touchBoundary: number;
	simulateMouseEvents: boolean;
	touchStartX: number;
	touchStartY: number;
	scrollStartX: number;
	scrollStartY: number;
	lastClickTime: number;
	lastTouchKey: string | null;
	lastTouchIdentifier: number;

	onTouchStart(event: Event): boolean;
	onTouchMove(event: Event): boolean;
	onTouchEnd(event: Event): boolean;
	onTouchCancel(): void;
	onClick(event: Event): boolean;
	onMouse(event: Event): boolean;

	needsClick(target: EventTarget): boolean;
	needsFocus(target: EventTarget): boolean;
	findControl(labelElement: HTMLLabelElement): Element | null;
	getTargetElementFromEventTarget(eventTarget: EventTarget): EventTarget;
	focus(targetElement: EventTarget): void;
	sendClick(targetElement: EventTarget, event: Event): void;
	makeMouseEvent(touch: Touch, type: string): MouseEvent;
	updateScrollParent(targetElement: EventTarget): void;
	touchHasMoved(event: Event): boolean;
	destroy(): void;

	/** True when FastClick has no work to do on this layer. */
	static notNeeded(layer: EventTarget): boolean;
	static version: string;
}

/**
 * FastClick.attach — the default (and CommonJS) export. Attaches FastClick
 * to `layer` and returns the instance. The constructor is available as the
 * `FastClick` property.
 */
export interface AttachFn {
	(layer: EventTarget, options?: FastClickOptions): FastClick;
	FastClick: typeof FastClick;
}

declare const attach: AttachFn;
export default attach;