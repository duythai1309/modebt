export const norm = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase()
    .replace(/\s+/g, "");
export function compare(actual, expected, prefix = "", modes = {}, out = []) {
  if (Array.isArray(expected)) {
    expected.forEach((v, i) =>
      compare(actual?.[i], v, prefix + "[" + i + "]", modes, out),
    );
    out.push({
      field: prefix + ".length",
      ok: actual?.length === expected.length,
    });
    return out;
  }
  if (expected !== null && typeof expected === "object") {
    for (const [k, v] of Object.entries(expected))
      compare(actual?.[k], v, prefix ? prefix + "." + k : k, modes, out);
    return out;
  }
  if (actual && typeof actual === "object" && "value" in actual)
    actual = actual.value;
  const ok =
    typeof expected === "string"
      ? modes[prefix] === "contains"
        ? norm(actual ?? "").includes(norm(expected))
        : norm(actual ?? "") === norm(expected)
      : actual === expected;
  out.push({ field: prefix, expected, actual, ok });
  return out;
}
export function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diagonal = old;
    }
  }
  return row[b.length];
}
