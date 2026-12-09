export const SUPPORTED_EXTENSIONS = [
  'mp4',
  'm4v',
  'mov',
  'webm',
  'mkv',
  'avi',
  'ogv',
  'ogg',
] as const;

export function extensionOf(name: string): string {
  const match = /\.([a-zA-Z0-9]+)$/.exec(name.trim());
  return match ? match[1].toLowerCase() : '';
}

export function isSupportedVideoFile(file: { name: string; type?: string }): boolean {
  const extension = extensionOf(file.name);
  if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(extension)) return true;
  return Boolean(file.type?.startsWith('video/'));
}

/** FFmpeg virtual filesystem name. Keep it fixed and extension-preserving. */
export function inputFileNameFor(originalName: string): string {
  const extension = extensionOf(originalName);
  return `input.${extension || 'bin'}`;
}

export function outputFileNameFor(format: 'mp4' | 'webm'): string {
  return `output.${format}`;
}

/** Drop the extension for display: "holiday.mp4" -> "holiday". */
export function displayBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, '') || name;
}
