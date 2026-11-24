import type { DbInstance } from '$lib/server/db';

declare global {
	namespace App {
		interface Locals {
			db: DbInstance;
			user: {
				id: string;
				username: string;
				displayName: string;
				avatarColor: string;
				email: string | null;
				role: 'admin' | 'user';
				isActive: boolean;
			} | null;
			sessionTokenHash: string | null;
		}

		interface Platform {
			env?: {
				DB?: import('@cloudflare/workers-types').D1Database;
				LOCAL_EXPORT_DIR?: string;
			};
		}
	}
}

export {};
