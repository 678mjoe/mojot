/** Format a study duration in seconds into compact zh-CN labels (`45秒`, `18分钟`, `1h5m`). */
export function formatDuration(sec: number): string {
	const safe = Math.max(0, Math.floor(sec));
	if (safe < 60) return `${safe}秒`;
	const h = Math.floor(safe / 3600);
	const m = Math.floor((safe % 3600) / 60);
	return h > 0 ? `${h}h${m}m` : `${m}分钟`;
}
