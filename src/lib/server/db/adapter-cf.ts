import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export function getAdapterDb(platform?: App.Platform) {
	const d1 = platform?.env?.DB;
	if (!d1) {
		throw new Error('Cloudflare D1 binding "DB" is missing in platform.env.');
	}
	return drizzle(d1, { schema });
}
