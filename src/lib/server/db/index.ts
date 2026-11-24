import { getAdapterDb } from '$db-adapter';

export type DbInstance = ReturnType<typeof getAdapterDb>;

export function getDb(platform?: App.Platform): DbInstance {
	return getAdapterDb(platform);
}
