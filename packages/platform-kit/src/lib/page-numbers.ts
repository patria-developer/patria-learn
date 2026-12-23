/** First, last, and the current page with its neighbours. null marks skipped numbers. */
export function pageNumbers(page: number, count: number): (number | null)[] {
  const keep = [...new Set([1, page - 1, page, page + 1, count])].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  let last = 0;
  for (const n of keep) {
    if (n - last === 2) out.push(n - 1);
    else if (n - last > 2) out.push(null);
    out.push(n);
    last = n;
  }
  return out;
}
