import type { DeckMeta, WordEntry, WordProgressRecord } from '$lib/types';

export interface ObsidianExportItem {
	word: WordEntry;
	progress: WordProgressRecord;
	unitLabel: string;
}

export interface ObsidianExportOptions {
	deck: DeckMeta;
	items: ObsidianExportItem[];
	scope: 'unknown' | 'all';
	groupBy: 'unit' | 'alpha' | 'frequency';
	includeNotes: boolean;
	exportedAtIso?: string;
}

function escapeYaml(text: string): string {
	return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`;
}

function formatMeaningsInline(word: WordEntry): string {
	return word.meanings.map((m) => `*${m.pos}* ${m.cn}`).join('；');
}

function getGroupKey(item: ObsidianExportItem, groupBy: ObsidianExportOptions['groupBy']): string {
	if (groupBy === 'unit') {
		return item.unitLabel || '已掌握归档';
	}
	if (groupBy === 'frequency') {
		return `考频 ★${item.word.frequency}`;
	}
	const ch = item.word.word.slice(0, 1).toUpperCase();
	return /[A-Z]/.test(ch) ? `字母 ${ch}` : '其他';
}

export function buildSingleObsidianMarkdown(options: ObsidianExportOptions): string {
	const exportedAt = options.exportedAtIso || new Date().toISOString().slice(0, 10);
	const unknownCount = options.items.filter((i) => i.progress.status === 'unknown').length;
	const masteredCount = options.items.filter((i) => i.progress.status === 'mastered').length;

	const lines: string[] = [
		'---',
		`title: ${escapeYaml(`${options.deck.title} · 生词汇总`)}`,
		`exam: ${escapeYaml(options.deck.exam)}`,
		`deck_id: ${escapeYaml(options.deck.id)}`,
		`exported_at: ${exportedAt}`,
		`unknown_count: ${unknownCount}`,
		`mastered_count: ${masteredCount}`,
		'tags:',
		'  - vocabulary',
		`  - ${options.deck.exam.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
		'---',
		'',
		`# ${options.deck.title} · 个人生词本`,
		'',
		`> 导出日期：${exportedAt} ｜ 未掌握：${unknownCount} 词 ｜ 已掌握：${masteredCount} 词`,
		''
	];

	if (options.items.length === 0) {
		lines.push('> 当前筛选条件下暂无生词。');
		return lines.join('\n') + '\n';
	}

	const groups = new Map<string, ObsidianExportItem[]>();
	for (const item of options.items) {
		const key = getGroupKey(item, options.groupBy);
		const arr = groups.get(key) || [];
		arr.push(item);
		groups.set(key, arr);
	}

	const sortedKeys = Array.from(groups.keys());
	if (options.groupBy === 'frequency') {
		sortedKeys.sort((a, b) => b.localeCompare(a));
	} else if (options.groupBy === 'alpha') {
		sortedKeys.sort((a, b) => a.localeCompare(b));
	}

	for (const groupName of sortedKeys) {
		const groupItems = groups.get(groupName) || [];
		lines.push(`## ${groupName} (${groupItems.length})`);
		lines.push('');

		for (const { word, progress } of groupItems) {
			const checked = progress.status === 'mastered' ? 'x' : ' ';
			const streakTag =
				progress.status === 'mastered' ? '已掌握' : `扫词连击 ${progress.knownStreak}/3`;
			lines.push(
				`- [${checked}] **${word.word}** \`${word.phonetic}\` — ${formatMeaningsInline(word)}  *(${streakTag})*`
			);
			lines.push(`  > [!example] ${word.example.scene}`);
			lines.push(`  > ${word.example.en}`);
			lines.push(`  > ${word.example.cn}`);
			if (word.tip) {
				lines.push(`  - 考点提示：${word.tip}`);
			}
			if (options.includeNotes && progress.note.trim()) {
				lines.push(`  - 我的助记：${progress.note.trim()}`);
			}
			lines.push('');
		}
	}

	return lines.join('\n').trimEnd() + '\n';
}

export function sanitizeSlugFilename(word: string): string {
	return word
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9._-]+/g, '-')
		.replace(/^-+|-+$/g, '') || 'word';
}

export function buildOneNotePerWordFiles(options: ObsidianExportOptions): Record<string, string> {
	const exportedAt = options.exportedAtIso || new Date().toISOString().slice(0, 10);
	const files: Record<string, string> = {};
	const examSafe = options.deck.exam.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '');
	const baseFileName = `${examSafe || options.deck.id}生词库.base`;
	const indexFileName = `00-${examSafe || options.deck.id}生词总览.md`;

	const indexLines: string[] = [
		'---',
		`title: ${escapeYaml(`${options.deck.title} · 生词总览`)}`,
		`exam: ${escapeYaml(options.deck.exam)}`,
		`exported_at: ${exportedAt}`,
		'---',
		'',
		`# ${options.deck.title} · 生词总览`,
		'',
		`> 共导出 **${options.items.length}** 个词条（可直接配合同目录 \`${baseFileName}\` 使用 Obsidian Bases 表格视图，或使用下方 Dataview 查询）。`,
		'',
		'```dataview',
		'TABLE phonetic AS "音标", meaning AS "释义", unit AS "个人Unit", known_streak AS "连击", status AS "状态"',
		'FROM "words"',
		`WHERE exam = "${options.deck.exam}"`,
		'SORT unit ASC, frequency DESC',
		'```',
		'',
		'## 词条索引',
		''
	];

	for (const item of options.items) {
		const { word, progress, unitLabel } = item;
		const slug = sanitizeSlugFilename(word.id || word.word);
		const filePath = `words/${slug}.md`;
		const reviewed = progress.status === 'mastered';

		indexLines.push(
			`- [[words/${slug}|${word.word}]] \`${word.phonetic}\` — ${word.brief} *(${unitLabel} · ${reviewed ? '已掌握' : `${progress.knownStreak}/3`})*`
		);

		const noteLines: string[] = [
			'---',
			`word: ${escapeYaml(word.word)}`,
			`phonetic: ${escapeYaml(word.phonetic)}`,
			`meaning: ${escapeYaml(word.brief)}`,
			`exam: ${escapeYaml(options.deck.exam)}`,
			`unit: ${escapeYaml(unitLabel)}`,
			`frequency: ${word.frequency}`,
			`status: ${progress.status}`,
			`known_streak: ${progress.knownStreak}`,
			`reviewed: ${reviewed}`,
			'tags:',
			'  - vocab',
			...word.tags.map((t) => `  - ${escapeYaml(t)}`),
			'---',
			'',
			`# ${word.word} \`${word.phonetic}\``,
			'',
			'## 释义',
			...word.meanings.map((m) => `- **${m.pos}** ${m.cn}`),
			'',
			`> [!example] 情景例句 · ${word.example.scene}`,
			`> ${word.example.en}`,
			`> ${word.example.cn}`,
			''
		];

		if (word.tip) {
			noteLines.push('## 考点与搭配');
			noteLines.push(word.tip);
			noteLines.push('');
		}

		noteLines.push('## 我的笔记');
		noteLines.push(options.includeNotes && progress.note.trim() ? progress.note.trim() : '');

		files[filePath] = noteLines.join('\n').trimEnd() + '\n';
	}

	files[indexFileName] = indexLines.join('\n').trimEnd() + '\n';

	files[baseFileName] = [
		'filters:',
		'  and:',
		`    - 'exam == "${options.deck.exam}"'`,
		'views:',
		'  - type: table',
		`    name: "${options.deck.exam} 生词本"`,
		'    order:',
		'      - word',
		'      - phonetic',
		'      - meaning',
		'      - unit',
		'      - frequency',
		'      - known_streak',
		'      - status',
		'      - reviewed',
		''
	].join('\n');

	return files;
}
