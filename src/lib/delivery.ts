// Older reports kept both durations but discarded the expedited fee.
export function deliveryLabel(value: string | null): string | null {
  if (!value) return null;
  const options = value.trim().match(
    /^(\d+ (?:days?|hours?))\s+(\d+ (?:days?|hours?))(\s*\(\+\$[\d,.]+\))?$/i
  );
  if (!options) return value;
  const [, standard, expedited, fee] = options;
  return `${standard} standard · ${expedited} expedited${fee ?? ''}`;
}
