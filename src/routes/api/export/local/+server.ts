import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDeckMeta, getDeckWords } from '$lib/server/decks';
import { buildPersonalUnits, getDeckUserData } from '$lib/server/progress';
import {
	buildOneNotePerWordFiles,
	buildSingleObsidianMarkdown,
	type ObsidianExportItem
} from '$lib/obsidian/markdown';
import { isLocalExportEnabled, writeLocalObsidianExport } from '$local-export';

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	if (!isLocalExportEnabled(platform)) {
		return json({ error: '当前环境未启用本地目录直写导出。' }, { status: 400 });
	}

	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const deckId = typeof body?.deckId === 'string' ? body.deckId : '';
	const mode = body?.mode === 'per_word' ? 'per_word' : 'single';
	const scope = body?.scope === 'all' ? 'all' : 'unknown';
	const groupBy =
		body?.groupBy === 'alpha' || body?.groupBy === 'frequency' ? body.groupBy : 'unit';
	const includeNotes = body?.includeNotes !== false;

	const deck = await getDeckMeta(locals.db, deckId);
	if (!deck) {
		return json({ error: '词库不存在。' }, { status: 404 });
	}

	const [{ words }, userData] = await Promise.all([
		getDeckWords(locals.db, deck.id),
		getDeckUserData(locals.db, locals.user.id, deck.id)
	]);

	const units = buildPersonalUnits(words, userData.progress, userData.state.unitSize);
	const unitByWordId = new Map<string, string>();
	for (const u of units) {
		for (const item of u.items) {
			unitByWordId.set(item.word.id, `Unit ${u.unitIndex}`);
		}
	}

	const wordMap = new Map(words.map((w) => [w.id, w]));
	const items: ObsidianExportItem[] = [];
	for (const prog of userData.progress) {
		if (scope === 'unknown' && prog.status !== 'unknown') continue;
		const w = wordMap.get(prog.wordId);
		if (!w) continue;
		items.push({
			word: w,
			progress: prog,
			unitLabel:
				prog.unitSeq === 0 ? '已掌握归档' : unitByWordId.get(w.id) || '未分配 Unit'
		});
	}

	const safeExam = deck.exam.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '') || deck.id;

	if (mode === 'per_word') {
		const files = buildOneNotePerWordFiles({
			deck,
			items,
			scope,
			groupBy,
			includeNotes
		});
		const res = await writeLocalObsidianExport(files, `${safeExam}-obsidian-notes`, platform);
		return json({
			ok: true,
			mode,
			exportDir: res.exportDir,
			fileCount: res.writtenFiles.length,
			wordCount: items.length
		});
	}

	const md = buildSingleObsidianMarkdown({
		deck,
		items,
		scope,
		groupBy,
		includeNotes
	});
	const res = await writeLocalObsidianExport(
		{ [`${safeExam}-生词本.md`]: md },
		null,
		platform
	);
	return json({
		ok: true,
		mode,
		exportDir: res.exportDir,
		fileCount: res.writtenFiles.length,
		wordCount: items.length
	});
};
