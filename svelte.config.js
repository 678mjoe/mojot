import adapterCloudflare from '@sveltejs/adapter-cloudflare';
import adapterLocal from './scripts/adapter-local.js';
import path from 'node:path';

const isCloudflare = process.env.BUILD_TARGET === 'cloudflare';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		adapter: isCloudflare
			? adapterCloudflare()
			: adapterLocal({ out: 'build' }),
		alias: {
			'$db-adapter': path.resolve(
				isCloudflare
					? 'src/lib/server/db/adapter-cf.ts'
					: 'src/lib/server/db/adapter-local.ts'
			),
			'$local-export': path.resolve(
				isCloudflare
					? 'src/lib/server/local-export-noop.ts'
					: 'src/lib/server/local-export-fs.ts'
			)
		}
	}
};

export default config;
