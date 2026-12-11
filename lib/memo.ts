/** Text written on chain: enough to re-run the backtest and check the hash. */
export type MemoFields = {
  hash: string;
  configId: string;
  fullReturnPct: number;
  survivorReturnPct: number;
  dead: number;
  sampled: number;
  trades: number;
};

const PREFIX = "VP1";

export function formatMemo(f: MemoFields): string {
  return [
    PREFIX,
    `h=${f.hash}`,
    `c=${f.configId}`,
    `full=${f.fullReturnPct.toFixed(2)}`,
    `surv=${f.survivorReturnPct.toFixed(2)}`,
    `dead=${f.dead}/${f.sampled}`,
    `t=${f.trades}`,
  ].join("|");
}

export function parseMemo(text: string): MemoFields | null {
  const [prefix, ...parts] = text.split("|");
  if (prefix !== PREFIX) return null;
  const get = (key: string) => parts.find((p) => p.startsWith(`${key}=`))?.slice(key.length + 1);
  const [dead, sampled] = (get("dead") ?? "").split("/").map(Number);
  const fields = {
    hash: get("h") ?? "",
    configId: get("c") ?? "",
    fullReturnPct: Number(get("full")),
    survivorReturnPct: Number(get("surv")),
    dead,
    sampled,
    trades: Number(get("t")),
  };
  const numbers = [fields.fullReturnPct, fields.survivorReturnPct, fields.dead, fields.sampled, fields.trades];
  return /^[0-9a-f]{64}$/.test(fields.hash) && fields.configId && numbers.every(Number.isFinite) ? fields : null;
}
