export function extractTruckPlate(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.toLowerCase().startsWith("sin")) return "";
  const match = trimmed.match(/^([A-Z0-9-]+)/i);
  return match ? match[1] : trimmed;
}

export function extractTrailerPlate(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.toLowerCase().startsWith("sin")) return "";
  const match = trimmed.match(/^([A-Z0-9-]+)/i);
  return match ? match[1] : trimmed;
}
