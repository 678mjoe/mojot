import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { buildPersonalUnits, getDeckUserData } from '$lib/server/progress';

export const load: PageServerLoad = async ({ params, locals, parent, depends }) => {
	depends('vocab:deck-progress');
	const { deck, words, user } = await parent();
	const unitIndex = Number(params.unitIndex);
	if (!Number.isInteger(unitIndex) || unitIndex < 1) {
		throw error(404, 'Unit 编号无效。');
	}

	const summary = await getDeckUserData(locals.db, locals.user!.id, deck.id, user.unitSizePref);
	if (!summary.state.round1CompletedAt) {
		throw redirect(303, `/decks/${deck.id}/study`);
	}
	const units = buildPersonalUnits(words, summary.progress, summary.state.unitSize);
	const unit = units.find((u) => u.unitIndex === unitIndex);

	if (!unit) {
		throw error(404, `Unit ${unitIndex} 不存在或已被重新均分。`);
	}

	return {
		unit,
		totalUnits: units.length,
		minSweepIntervalHours: summary.minSweepIntervalHours,
		minSweepIntervalMs: summary.minSweepIntervalMs,
		serverNow: Date.now()
	};
};
