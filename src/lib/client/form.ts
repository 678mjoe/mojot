import type { SubmitFunction } from '@sveltejs/kit';

export interface EnhanceHandlerOptions {
	onStart?: () => void;
	onEnd?: () => void;
	onError: (message: string) => void;
	reset?: boolean;
}

/**
 * Formats non-ActionResult form errors (CSRF 403, 5xx, HTML error responses,
 * or network failures) into user-facing Chinese messages.
 */
export function formatActionError(status: number | undefined, error: unknown): string {
	const rawMessage =
		typeof error === 'string'
			? error
			: error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
				? error.message
				: '';

	if (status === 403 || /cross-site\s+post/i.test(rawMessage)) {
		return '请求被安全校验拦截 (403)。请刷新页面重试；若为本地 HTTP 部署，请确认已配置 ORIGIN 环境变量。';
	}

	if (status && status >= 500) {
		return `服务器暂时出错 (${status})，请稍后重试。`;
	}

	if (error instanceof SyntaxError || /unexpected token|is not valid json|json\.parse/i.test(rawMessage)) {
		return '服务器返回了异常响应，请刷新页面重试；若为本地 HTTP 部署，请确认已配置 ORIGIN 环境变量。';
	}

	if (rawMessage && /fetch|network|failed to fetch|load failed/i.test(rawMessage)) {
		return '网络连接异常，请检查网络后重试。';
	}

	if (rawMessage) {
		return status ? `${rawMessage} (${status})` : rawMessage;
	}

	return status ? `请求失败 (${status})，请刷新页面重试。` : '网络连接失败，请稍后重试。';
}

/**
 * Creates a SvelteKit `use:enhance` submit handler that prevents silent failures
 * on 403/500/network errors by surfacing errors inline instead of resetting silently.
 */
export function createEnhanceHandler(options: EnhanceHandlerOptions): SubmitFunction {
	return () => {
		options.onError('');
		options.onStart?.();

		return async ({ result, update }) => {
			try {
				if (result.type === 'error') {
					options.onError(formatActionError(result.status, result.error));
					return;
				}

				if (
					result.type !== 'success' &&
					result.type !== 'failure' &&
					result.type !== 'redirect'
				) {
					const raw = result as unknown as Record<string, unknown> | null;
					options.onError(formatActionError(undefined, raw?.message ?? raw?.error ?? raw));
					return;
				}

				await update(options.reset === undefined ? undefined : { reset: options.reset });
			} catch (err) {
				options.onError(formatActionError(undefined, err));
			} finally {
				options.onEnd?.();
			}
		};
	};
}
