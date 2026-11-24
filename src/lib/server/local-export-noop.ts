export function getLocalExportDir(_platform?: App.Platform): string | null {
	return null;
}

export function isLocalExportEnabled(_platform?: App.Platform): boolean {
	return false;
}

export async function writeLocalObsidianExport(
	_files: Record<string, string>,
	_subDir: string | null,
	_platform?: App.Platform
): Promise<{ exportDir: string; writtenFiles: string[] }> {
	throw new Error('Direct disk export is only available in local self-hosted mode.');
}
