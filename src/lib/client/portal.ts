let activeModalCount = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';

const FOCUSABLE_SELECTOR =
	'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Mounts an element directly under `document.body` so ancestor transforms or
 * stacking contexts cannot clip `position: fixed` overlays.
 */
export function portal(node: HTMLElement) {
	if (typeof document !== 'undefined') {
		document.body.appendChild(node);
	}

	return {
		destroy() {
			if (node.isConnected) {
				node.remove();
			}
		}
	};
}

/**
 * Locks background document scrolling, focuses the dialog, traps Tab focus,
 * and restores prior scroll and focus state when torn down.
 */
export function modalDialog(node: HTMLElement) {
	if (typeof document === 'undefined') {
		return {};
	}

	if (activeModalCount === 0) {
		savedHtmlOverflow = document.documentElement.style.overflow;
		savedBodyOverflow = document.body.style.overflow;
		document.documentElement.style.overflow = 'hidden';
		document.body.style.overflow = 'hidden';
	}
	activeModalCount += 1;

	const previouslyFocused =
		document.activeElement instanceof HTMLElement ? document.activeElement : null;

	const rafId = requestAnimationFrame(() => {
		if (node.isConnected) {
			node.focus({ preventScroll: true });
		}
	});

	function getFocusable(): HTMLElement[] {
		return Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
			(el) => !el.hasAttribute('hidden') && el.getClientRects().length > 0
		);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key !== 'Tab') return;

		const focusables = getFocusable();
		if (focusables.length === 0) {
			e.preventDefault();
			node.focus();
			return;
		}

		const first = focusables[0];
		const last = focusables[focusables.length - 1];
		const active = document.activeElement;

		if (!node.contains(active)) {
			e.preventDefault();
			(e.shiftKey ? last : first).focus();
			return;
		}

		if (e.shiftKey) {
			if (active === first || active === node) {
				e.preventDefault();
				last.focus();
			}
		} else if (active === last) {
			e.preventDefault();
			first.focus();
		}
	}

	node.addEventListener('keydown', handleKeydown);

	return {
		destroy() {
			cancelAnimationFrame(rafId);
			node.removeEventListener('keydown', handleKeydown);

			activeModalCount = Math.max(0, activeModalCount - 1);
			if (activeModalCount === 0) {
				document.documentElement.style.overflow = savedHtmlOverflow;
				document.body.style.overflow = savedBodyOverflow;
			}

			if (previouslyFocused && previouslyFocused.isConnected) {
				previouslyFocused.focus({ preventScroll: true });
			}
		}
	};
}
