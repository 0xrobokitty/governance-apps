// Sequential batches bound each independent RPC stream even for the largest supported roster.
export async function readRosterBatches<T, R>(items: T[], read: (items: T[]) => Promise<readonly R[]>): Promise<R[]> {
  const result: R[] = [];
  for (let i = 0; i < items.length; i += 16) result.push(...await read(items.slice(i, i + 16)));
  return result;
}
