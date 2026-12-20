// Format final Chinese phrases only. Preserve provider punctuation and identifiers.
export function punctuate(text: string) {
  if (!/\p{Script=Han}/u.test(text)) return text;
  const phrase = text
    .trim()
    .replace(/(\p{Script=Han})[ \t]{2,}(?=\p{Script=Han})/gu, "$1，");
  if (!/\p{Script=Han}$/u.test(phrase)) return phrase;
  return (
    phrase +
    (/(?:[吗么呢]|好不好|行不行)$|^(?:请问|为什么|怎么|能否|是否|如何)/u.test(
      phrase,
    )
      ? "？"
      : "。")
  );
}
