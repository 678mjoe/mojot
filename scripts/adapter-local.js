import { readFileSync } from 'node:fs';
import path from 'node:path';
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import replace from '@rollup/plugin-replace';

const adapterFiles = path.resolve('node_modules/@sveltejs/adapter-node/files');

/** @param {{ out?: string; precompress?: boolean; envPrefix?: string }} [opts] */
export default function adapterLocal(opts = {}) {
	const { out = 'build', precompress = true, envPrefix = '' } = opts;

	return {
		name: 'adapter-local-node',
		/** @param {import('@sveltejs/kit').Builder} builder */
		async adapt(builder) {
			const tmp = builder.getBuildDirectory('adapter-node');

			builder.rimraf(out);
			builder.rimraf(tmp);
			builder.mkdirp(tmp);

			builder.log.minor('Copying assets');
			builder.writeClient(`${out}/client${builder.config.kit.paths.base}`);
			builder.writePrerendered(`${out}/prerendered${builder.config.kit.paths.base}`);

			if (precompress) {
				builder.log.minor('Compressing assets');
				await Promise.all([
					builder.compress(`${out}/client`),
					builder.compress(`${out}/prerendered`)
				]);
			}

			builder.log.minor('Building server');

			const entries = `${tmp}/entries`;
			builder.copy(adapterFiles, entries);

			const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
			const server = builder.getServerDirectory();

			/** @type {Record<string, string>} */
			const input = {
				index: `${entries}/index.js`,
				env: `${entries}/env.js`,
				handler: `${entries}/handler.js`,
				shims: `${entries}/shims.js`
			};

			if (builder.hasServerInstrumentationFile?.()) {
				input['instrumentation.server'] = `${server}/instrumentation.server.js`;
			}

			const bundle = await rollup({
				input,
				external: [
					/^node:/,
					/^bun:/,
					...Object.keys(pkg.dependencies || {}).map((d) => new RegExp(`^${d}(\\/.*)?$`))
				],
				plugins: [
					{
						name: 'adapter-local:alias',
						resolveId(id) {
							if (id === 'SERVER') return `${server}/index.js`;
							if (id === 'MANIFEST') return `${server}/manifest.js`;
						}
					},
					nodeResolve({
						preferBuiltins: true,
						exportConditions: ['node']
					}),
					replace({
						include: [`${entries}/**`],
						values: {
							BASE: JSON.stringify(builder.config.kit.paths.base),
							ENV_PREFIX: JSON.stringify(envPrefix),
							PRECOMPRESS: JSON.stringify(precompress),
							PRERENDERED: `new Set(${JSON.stringify(builder.prerendered.paths)})`
						},
						preventAssignment: true
					}),
					commonjs({ strictRequires: true }),
					json()
				]
			});

			const serverPathLength = server.length + 1;

			await bundle.write({
				dir: out,
				format: 'esm',
				sourcemap: true,
				chunkFileNames: 'server/chunks/[name]-[hash].js',
				manualChunks(id) {
					if (id.startsWith(server)) {
						return id.slice(serverPathLength);
					}
				}
			});
		},

		supports: {
			read: () => true,
			instrumentation: () => true
		}
	};
}
