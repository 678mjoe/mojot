export interface SwipeControllerOptions {
	threshold?: number;
	maxOffset?: number;
	onOffset: (dx: number) => void;
	onSwipeLeft: () => void;
	onSwipeRight: () => void;
}

export function createHorizontalSwipe(opts: SwipeControllerOptions) {
	const threshold = opts.threshold ?? 72;
	const maxOffset = opts.maxOffset ?? 140;

	let start: { x: number; y: number; pointerId: number } | null = null;
	let locked: 'h' | 'v' | null = null;
	let offset = 0;

	function reset() {
		start = null;
		locked = null;
		if (offset !== 0) {
			offset = 0;
			opts.onOffset(0);
		}
	}

	function onPointerDown(e: PointerEvent) {
		if (e.pointerType !== 'touch') return;
		const target = e.target as HTMLElement | null;
		if (target?.closest('button, a, input, select, textarea')) return;
		start = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
		locked = null;
		offset = 0;
		opts.onOffset(0);
	}

	function onPointerMove(e: PointerEvent) {
		if (!start || e.pointerId !== start.pointerId) return;
		const dx = e.clientX - start.x;
		const dy = e.clientY - start.y;
		if (!locked) {
			if (Math.hypot(dx, dy) < 10) return;
			locked = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v';
		}
		if (locked === 'h') {
			offset = Math.max(-maxOffset, Math.min(maxOffset, dx));
			opts.onOffset(offset);
		}
	}

	function onPointerEnd(e: PointerEvent) {
		if (!start || e.pointerId !== start.pointerId) return;
		const shouldTrigger = locked === 'h';
		const finalOffset = offset;
		reset();
		if (!shouldTrigger) return;
		if (finalOffset >= threshold) {
			opts.onSwipeRight();
		} else if (finalOffset <= -threshold) {
			opts.onSwipeLeft();
		}
	}

	return {
		onPointerDown,
		onPointerMove,
		onPointerEnd,
		reset
	};
}
