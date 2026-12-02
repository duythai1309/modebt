import { normalizeVi } from "./vi";
import { vnNumberWords } from "./vn-number-words";
export function spokenAmount(text: string): number | null {
  const normalized = normalizeVi(text);
  const mixed = normalized.match(
    /\b(\d+(?:[,.]\d+)?)\s*(trieu|tr|nghin|ngan|k)\s+ruoi\b/,
  );
  if (mixed)
    return (
      (Number(mixed[1].replace(",", ".")) + 0.5) *
      (mixed[2] === "trieu" || mixed[2] === "tr" ? 1000000 : 1000)
    );
  const tokens =
    normalized.match(
      /\b(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|nghin|ngan|trieu|ty|ti|chan|linh|le|ruoi)\b(?:[ ,]+(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|nghin|ngan|trieu|ty|ti|chan|linh|le|ruoi)\b)*/g,
    ) ?? [];
  for (const phrase of tokens) {
    if (!/nghin|ngan|trieu|ty|ti|chuc/.test(phrase)) continue;
    const n = vnNumberWords(phrase);
    if (n !== null)
      return /chuc/.test(phrase) && !/(nghin|ngan|trieu|ty|ti)/.test(phrase)
        ? n * 1000
        : n;
  }
  return null;
}
export function correctVoiceNames(text: string, names: string[]): string {
  // Shared words alone never authorize changing a name. Correct accents/casing
  // only for an exact normalized span with a unique registry name.
  const groups = new Map<string, string[]>();
  for (const name of names) {
    const n = normalizeVi(name);
    groups.set(n, [...(groups.get(n) ?? []), name]);
  }
  let result = text;
  for (const [n, choices] of groups) {
    if (choices.length !== 1) continue;
    const words = result.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 2) {
      const end = i + n.split(" ").length * 2 - 1;
      if (normalizeVi(words.slice(i, end).join("")) === n) {
        words.splice(i, end - i, choices[0]);
        result = words.join("");
        break;
      }
    }
  }
  return result;
}
