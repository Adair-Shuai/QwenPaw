import assert from "node:assert/strict";
import test from "node:test";
import { windowsInstallers } from "../src/pages/Downloads/windowsInstallers.ts";

function artifact(version, ext) {
  const filename = `UGSci-Tauri-${version}-Windows-${ext}`;
  return {
    version,
    id: filename,
    product: "desktop",
    platform: "win-tauri",
    filename,
    url: `/files/apps/desktop/win-tauri/${filename}`,
    sha256: (ext === "setup.exe" ? "a" : "b").repeat(64),
  };
}

test("a Windows version keeps its own EXE and offline ZIP in either order", () => {
  const exe = artifact("2.3.1b6", "setup.exe");
  const zip = artifact("2.3.1b6", "portable.zip");
  const older = artifact("2.3.1b5", "setup.exe");
  const onlyZip = artifact("2.3.1b3", "portable.zip");
  for (const pair of [
    [exe, zip],
    [zip, exe],
  ]) {
    const result = windowsInstallers([...pair, older, onlyZip]);
    assert.deepEqual(result.versions, [exe, older, onlyZip]);
    assert.deepEqual([...result.alternatives], [[exe.id, zip]]);
  }
});

test("do not promote an unverified, unrelated or mismatched file", () => {
  const exe = artifact("2.3.1b6", "setup.exe");
  const zip = artifact("2.3.1b6", "portable.zip");
  for (const change of [
    { product: "plugins" },
    { platform: "mac-tauri" },
    { version: "2.3.1b5" },
    { url: "/other/archive.zip" },
    { sha256: "incomplete" },
  ]) {
    const files = [exe, { ...zip, ...change }];
    const result = windowsInstallers(files);
    assert.deepEqual(result.versions, files);
    assert.equal(result.alternatives.size, 0);
  }
});
