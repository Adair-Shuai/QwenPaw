/**
 * Tests for layouts/constants.
 *
 * Covers:
 * - URL constants
 * - getWebsiteLang()
 * - getDocsUrl(), getFaqUrl(), getReleaseNotesUrl()
 * - isStableVersion()
 * - compareVersions()
 * - UPDATE_MD structure
 */
import { describe, it, expect } from "vitest";
import {
  DESKTOP_UPDATE_MANIFEST_URL,
  GITHUB_URL,
  getWebsiteLang,
  getDocsUrl,
  getFaqUrl,
  getReleaseNotesUrl,
  isStableVersion,
  compareVersions,
  UPDATE_MD,
} from "./constants";

describe("URL constants", () => {
  it("uses the promoted OSS desktop update manifest", () => {
    expect(DESKTOP_UPDATE_MANIFEST_URL).toContain(
      "ugsci-download.oss-cn-beijing.aliyuncs.com",
    );
    expect(DESKTOP_UPDATE_MANIFEST_URL).toContain("qwenpaw-tauri-latest.json");
  });

  it("GITHUB_URL points to QwenPaw repo", () => {
    expect(GITHUB_URL).toContain("github.com");
    expect(GITHUB_URL).toContain("QwenPaw");
  });
});

describe("getWebsiteLang", () => {
  it.each([
    ["zh", "zh"],
    ["zh-CN", "zh"],
    ["zh-TW", "zh"],
    ["en", "en"],
    ["en-US", "en"],
    ["ja", "en"],
    ["ru", "en"],
  ])("returns %s for input %s", (input, expected) => {
    expect(getWebsiteLang(input)).toBe(expected);
  });
});

describe("getDocsUrl", () => {
  it("opens the bundled offline UGSci manual and includes lang param", () => {
    const url = getDocsUrl("zh");
    expect(url).toContain("lang=zh");
    expect(url).toContain("/api/ugsci/docs/");
  });
});

describe("getFaqUrl", () => {
  it("includes lang param", () => {
    const url = getFaqUrl("en");
    expect(url).toContain("lang=en");
    expect(url).toContain("/docs/faq");
  });
});

describe("getReleaseNotesUrl", () => {
  it("includes lang param", () => {
    const url = getReleaseNotesUrl("zh");
    expect(url).toContain("lang=zh");
    expect(url).toContain("/release-notes");
  });
});

describe("isStableVersion", () => {
  it.each([
    ["1.0.0", true],
    ["2.3.4", true],
    ["1.0.0.post1", true],
    ["1.0.0a1", false],
    ["1.0.0beta2", false],
    ["1.0.0-beta.2", false],
    ["2.0rc1", false],
    ["3.0.0dev1", false],
    ["1.0.0c3", false],
  ])("isStableVersion(%s) → %s", (version, expected) => {
    expect(isStableVersion(version)).toBe(expected);
  });
});

describe("compareVersions", () => {
  it("orders Matrix development updates before alpha beta rc and stable", () => {
    const versions = [
      "0.1.0.dev1",
      "0.1.0.dev2",
      "0.1.0a1",
      "0.1.0b1",
      "0.1.0rc1",
      "0.1.0",
      "0.1.0.post1",
    ];
    for (let index = 1; index < versions.length; index++) {
      expect(
        compareVersions(versions[index], versions[index - 1]),
      ).toBeGreaterThan(0);
      expect(
        compareVersions(versions[index - 1], versions[index]),
      ).toBeLessThan(0);
    }
    expect(compareVersions("0.1.0.dev2", "0.1.0.dev2")).toBe(0);
    expect(compareVersions("0.1.0.dev10", "0.1.0.dev2")).toBeGreaterThan(0);
    expect(compareVersions("0.1.0dev2", "0.1.0.dev2")).toBe(0);
  });

  it.each([
    ["1.0.0", "2.0.0", -1],
    ["2.0.0", "1.0.0", 1],
    ["1.0.0", "1.0.0", 0],
    ["1.0.0", "1.0.1", -1],
    ["1.0.1", "1.0.0", 1],
    ["1.0.0a1", "1.0.0", -1],
    ["1.0.0", "1.0.0a1", 1],
    ["1.0.0b1", "1.0.0", -1],
    ["1.0.0rc1", "1.0.0", -1],
    ["1.0.0a1", "1.0.0b1", -1],
    ["1.0.0b1", "1.0.0rc1", -1],
    ["2.1.1-beta.6", "2.1.1b6", 0],
    ["2.1.1-alpha.2", "2.1.1a2", 0],
    ["2.1.1-rc.3", "2.1.1rc3", 0],
    ["1.0.0", "1.0.0.post1", -1],
    ["1.0.0.post1", "1.0.0.post2", -1],
    ["2.3.1b3.dev1", "2.3.1-beta.3", -1],
    ["2.3.1-beta.3.dev.1+post.2", "2.3.1b3.post2.dev1", 0],
    ["2.3.1+post.1", "2.3.1.post1", 0],
  ] as [string, string, number][])(
    "compareVersions(%s, %s) → %s",
    (a, b, expected) => {
      const result = compareVersions(a, b);
      expect(Math.sign(result)).toBe(expected);
    },
  );
});

describe("UPDATE_MD", () => {
  it("has entries for zh, ru, and en", () => {
    expect(UPDATE_MD).toHaveProperty("zh");
    expect(UPDATE_MD).toHaveProperty("ru");
    expect(UPDATE_MD).toHaveProperty("en");
  });

  it("each entry is a non-empty string", () => {
    for (const [, md] of Object.entries(UPDATE_MD)) {
      expect(typeof md).toBe("string");
      expect(md.length).toBeGreaterThan(0);
      expect(md).not.toMatch(/docker pull agentscope\/qwenpaw/);
    }
  });
});
