import type { FileMetadata } from "./types";

/** Only group the two official first-install artifacts of one release. */
export function windowsInstallers(files: FileMetadata[]) {
  const standard = new Set<string>();
  const offline = new Map<string, FileMetadata>();
  for (const file of files) {
    const { version, filename, platform, product, url, sha256 } = file;
    if (
      product !== "desktop" ||
      platform !== "win-tauri" ||
      !/^\d[\w.+-]*$/.test(version) ||
      url !== `/files/apps/desktop/win-tauri/${filename}` ||
      !/^[\da-f]{64}$/i.test(sha256)
    ) {
      continue;
    }
    const stem = `UGSci-Tauri-${version}-Windows-`;
    if (filename === stem + "setup.exe") standard.add(file.id);
    if (filename === stem + "portable.zip") offline.set(version, file);
  }

  const alternatives = new Map<string, FileMetadata>();
  const paired = new Set<string>();
  for (const file of files) {
    const zip = offline.get(file.version);
    if (standard.has(file.id) && zip) {
      alternatives.set(file.id, zip);
      paired.add(zip.id);
    }
  }
  // Keep older ZIP-only releases selectable.
  return {
    versions: files.filter((file) => !paired.has(file.id)),
    alternatives,
  };
}
