import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { applyProgressAction, type ProgressActionInput } from '$lib/server/progress';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body || typeof body.action !== 'string' || typeof body.deckId !== 'string') {
		return json({ error: 'Invalid progress payload.' }, { status: 400 });
	}

	const action = body.action;
	const deckId = body.deckId;
	const dateYmd = typeof body.dateYmd === 'string' ? body.dateYmd : undefined;

	let parsed: ProgressActionInput | null = null;
	if (action === 'flag_unknown' && typeof body.wordId === 'string') {
		parsed = { action, deckId, wordId: body.wordId, dateYmd };
	} else if (action === 'unflag_round1' && typeof body.wordId === 'string') {
		parsed = { action, deckId, wordId: body.wordId };
	} else if (action === 'sweep_pass' && typeof body.wordId === 'string') {
		parsed = { action, deckId, wordId: body.wordId, dateYmd };
	} else if (action === 'sweep_fail' && typeof body.wordId === 'string') {
		parsed = { action, deckId, wordId: body.wordId };
	} else if (
		action === 'update_note' &&
		typeof body.wordId === 'string' &&
		typeof body.note === 'string'
	) {
		parsed = { action, deckId, wordId: body.wordId, note: body.note };
	} else if (action === 'advance_round1' && typeof body.cursor === 'number') {
		parsed = { action, deckId, cursor: body.cursor, dateYmd };
	} else if (action === 'start_new_screen_round') {
		parsed = { action, deckId };
	} else if (action === 'update_unit_size' && typeof body.unitSize === 'number') {
		parsed = { action, deckId, unitSize: body.unitSize };
	} else if (action === 'rebalance_units') {
		parsed = { action, deckId };
	}

	if (!parsed) {
		return json({ error: 'Invalid or unsupported action.' }, { status: 400 });
	}

	const result = await applyProgressAction(locals.db, locals.user.id, parsed);
	if (!result.ok) {
		return json(
			{
				error: result.error,
				remainingMs: result.remainingMs,
				nextAvailableAt: result.nextAvailableAt
			},
			{ status: result.status }
		);
	}

	return json({ ok: true, ...(result.data || {}) });
};
