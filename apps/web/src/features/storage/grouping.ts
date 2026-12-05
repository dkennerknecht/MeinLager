export function compareStorageCodes(left?: string | null, right?: string | null) {
  return String(left ?? "").localeCompare(String(right ?? ""), "de", { numeric: true, sensitivity: "base" });
}

export function getShelfGroupCode(code?: string | null) {
  const normalized = String(code ?? "").trim().toUpperCase();
  if (!normalized) {
    return "#";
  }
  const alphaPrefix = normalized.match(/^[A-Z]+/)?.[0] ?? normalized;
  return alphaPrefix[0] ?? "#";
}
