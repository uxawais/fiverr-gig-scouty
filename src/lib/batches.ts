// Keep UI batches comfortably below the Workers Free external subrequest
// limit (50 per invocation). A fresh analysis can use up to 7 outbound calls
// per gig; importing a gig uses two database requests plus a shared log write.
export const MAX_ANALYZE_URLS = 25;
export const MAX_BACKUP_GIGS = 500;
export const ANALYZE_BATCH_SIZE = 5;
export const IMPORT_BATCH_SIZE = 15;

export function splitBatches<T>(items: readonly T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let offset = 0; offset < items.length; offset += size) {
    batches.push(items.slice(offset, offset + size));
  }
  return batches;
}
