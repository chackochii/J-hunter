/** Run `fn` over `items` with at most `limit` in flight. Results keep input order. */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Like mapLimit, but a failure in one item is captured instead of aborting the rest. */
export async function settleLimit(items, limit, fn) {
  return mapLimit(items, limit, async (item, i) => {
    try {
      return { ok: true, item, value: await fn(item, i) };
    } catch (error) {
      return { ok: false, item, error };
    }
  });
}

export function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
