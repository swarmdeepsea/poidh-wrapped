// Minimal JSON-RPC client with endpoint rotation and retries. Read-only calls only.
export function makeRpc(urls) {
  let i = 0;
  async function call(method, params, tries = 8) {
    let lastErr;
    for (let t = 0; t < tries; t++) {
      const url = urls[(i + t) % urls.length];
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
          signal: AbortSignal.timeout(30_000),
        });
        const text = await r.text();
        let j;
        try { j = JSON.parse(text); } catch { throw new Error(`HTTP ${r.status} non-JSON`); }
        if (j.error) {
          const e = new Error(j.error.message || JSON.stringify(j.error));
          e.rpc = j.error;
          // range errors are the caller's problem, bubble immediately
          if (/range|too many|limit exceeded|10000 results|query returned more/i.test(e.message) && method === 'eth_getLogs') throw e;
          throw e;
        }
        i = (i + t) % urls.length;
        return j.result;
      } catch (e) {
        lastErr = e;
        if (e.rpc && method === 'eth_getLogs' && /range|more than|too many|limit exceeded|10000 results|query returned more|10000/i.test(e.message)) throw e;
        await new Promise((res) => setTimeout(res, 400 * (t + 1) + Math.random() * 300));
      }
    }
    throw lastErr;
  }
  return { call };
}

export const hex = (n) => '0x' + BigInt(n).toString(16);

export async function blockNumber(rpc) {
  return Number(BigInt(await rpc.call('eth_blockNumber', [])));
}

export async function blockTs(rpc, n) {
  const b = await rpc.call('eth_getBlockByNumber', [hex(n), false]);
  return Number(BigInt(b.timestamp));
}

// First block with timestamp >= ts (binary search).
export async function blockAtOrAfter(rpc, ts, lo = 1, hi) {
  hi ??= await blockNumber(rpc);
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if ((await blockTs(rpc, mid)) >= ts) hi = mid; else lo = mid;
  }
  return hi;
}
