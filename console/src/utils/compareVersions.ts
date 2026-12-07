function compareLabels(a: string, b: string): number {
  const tokenize = (value: string) =>
    value
      .replace(/^v/i, "")
      .split(/[.+-]/)
      .flatMap((part) => part.match(/\d+|[a-z]+/gi) ?? [])
      .map((part) => {
        if (/^\d+$/.test(part)) return Number(part);
        const label = part.toLowerCase();
        return label === "alpha" ? "a" : label === "beta" ? "b" : label;
      });
  const left = tokenize(a);
  const right = tokenize(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const l = left[index] ?? 0;
    const r = right[index] ?? 0;
    if (l === r) continue;
    if (typeof l === "number" && typeof r === "number") return l - r;
    if (typeof l === "number") return 1;
    if (typeof r === "number") return -1;
    return l.localeCompare(r);
  }
  return 0;
}

// Compare the PEP 440 forms used by Python and their desktop wire equivalents.
function releaseKey(value: string) {
  const normalized = value
    .trim()
    .replace(/\+post\.(\d+)$/i, ".post$1")
    .replace(/([.-]?dev[.-]?\d+)(\.post\d+)$/i, "$2$1");
  const match = normalized.match(
    /^v?(\d+(?:\.\d+)*)(?:[-.]?(a|alpha|b|beta|c|rc)[.-]?(\d+))?(?:[.-]post[.-]?(\d+))?(?:[-.]?dev[.-]?(\d+))?$/i,
  );
  if (!match) return null;
  const [, release, pre, revision, post, dev] = match;
  const label = pre?.toLowerCase();
  const stage = label
    ? ["a", "alpha"].includes(label)
      ? 0
      : ["b", "beta"].includes(label)
      ? 1
      : 2
    : dev !== undefined && post === undefined
    ? -1
    : 3;
  return {
    release: release.split(".").map(Number),
    suffix: [
      stage,
      Number(revision ?? 0),
      Number(post ?? -1),
      Number(dev ?? Infinity),
    ],
  };
}

export function compareVersions(a: string, b: string): number {
  const left = releaseKey(a);
  const right = releaseKey(b);
  if (!left || !right) return compareLabels(a, b);
  for (
    let i = 0;
    i < Math.max(left.release.length, right.release.length);
    i++
  ) {
    const difference = (left.release[i] ?? 0) - (right.release[i] ?? 0);
    if (difference) return difference;
  }
  for (let i = 0; i < left.suffix.length; i++) {
    if (left.suffix[i] !== right.suffix[i])
      return left.suffix[i] - right.suffix[i];
  }
  return 0;
}
