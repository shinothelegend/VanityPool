// Records real candles from two pools as a TEST fixture. The product never reads this file.
// Run with: node --env-file=.env.local scripts/fetch-fixture.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const HORIZON_DAYS = 14;
const POOLS = [
  { symbol: "DEV", address: "FkVfhzm9WSPeZKMMgn4j1Nird9odUyU7fhsM36ov5wcf" },
  { symbol: "meme", address: "vP11eM8gWxogzMYVvyyVVFqy4kkwsj7yGDFxfCvJMax" },
];

const headers = { "x-cg-pro-api-key": process.env.CG_API_KEY };
const base = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/pools";

const pools = [];
for (const { symbol, address } of POOLS) {
  const info = await (await fetch(`${base}/${address}`, { headers })).json();
  const createdTs = Math.floor(Date.parse(info.data.attributes.pool_created_at) / 1000);
  const endTs = createdTs + HORIZON_DAYS * 86400;
  const sourceUrl = `${base}/${address}/ohlcv/hour?aggregate=1&limit=1000&currency=usd&before_timestamp=${endTs}`;
  const body = await (await fetch(sourceUrl, { headers })).json();
  const candles = body.data.attributes.ohlcv_list
    .map(([ts, o, h, l, c, v]) => ({ ts, o, h, l, c, v }))
    .filter((c) => c.ts >= createdTs - 3600 && c.ts < endTs && c.v >= 1)
    .sort((a, b) => a.ts - b.ts);
  console.log(symbol, candles.length, "candles");
  pools.push({ address, symbol, createdTs, endTs, sourceUrl, candles });
}

mkdirSync("lib/engine/__fixtures__", { recursive: true });
writeFileSync(
  "lib/engine/__fixtures__/pools.json",
  JSON.stringify({ note: "Test fixture only. CoinGecko onchain OHLCV.", fetchedAt: new Date().toISOString(), pools }, null, 1) + "\n",
);
