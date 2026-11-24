import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

export function getLocalExportDir(platform?: App.Platform): string | null {
	const dir = (platform?.env?.LOCAL_EXPORT_DIR || process.env.LOCAL_EXPORT_DIR || '').trim();
	return dir ? resolve(dir) : null;
}

export function isLocalExportEnabled(platform?: App.Platform): boolean {
	return getLocalExportDir(platform) !== null;
}

export async function writeLocalObsidianExport(
	files: Record<string, string>,
	subDir: string | null,
	platform?: App.Platform
): Promise<{ exportDir: string; writtenFiles: string[] }> {
	const baseDir = getLocalExportDir(platform);
	if (!baseDir) {
		throw new Error('LOCAL_EXPORT_DIR is not configured.');
	}

	const targetRoot = subDir ? resolve(baseDir, subDir) : baseDir;
	if (targetRoot !== baseDir && !targetRoot.startsWith(baseDir + sep)) {
		throw new Error('Invalid export subdirectory path.');
	}

	mkdirSync(targetRoot, { recursive: true });
	const writtenFiles: string[] = [];

	for (const [relPath, content] of Object.entries(files)) {
		const cleanRel = relPath.replace(/^\/+/, '');
		const destPath = resolve(targetRoot, cleanRel);
		if (!destPath.startsWith(targetRoot + sep)) {
			throw new Error(`Unsafe file path detected: ${relPath}`);
		}
		mkdirSync(dirname(destPath), { recursive: true });
		writeFileSync(destPath, content, 'utf8');
		writtenFiles.push(destPath);
	}

	return { exportDir: targetRoot, writtenFiles };
}
