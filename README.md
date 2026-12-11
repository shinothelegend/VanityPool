# VanityPool

**A Solana DEX strategy backtester that includes the pools that died.**

Most backtests sample pools that still exist, which flatters every strategy. VanityPool picks pools by the day they
were **created**, never by how they are doing now, and replays your rules on all of them.

Built for the Long Tail hackathon (CoinGecko API × Superteam), Trading &amp; Financial Markets track.

**The example run:** 100 PumpSwap pools born on 15 September 2025, buying each in its first hours. On survivors only
the strategy returns **+4.03%** (18 trades). On every sampled pool it returns **−64.51%** (33 trades). This is the
sharpest of the three built-in rules; waiting six hours for a breakout gives +3.09% against +2.46%.

## Run it

You need Node 22 or newer and a CoinGecko API key on the **Analyst plan or above** (the megafilter endpoint requires it).

```bash
npm install
cp .env.example .env.local   # then set CG_API_KEY
npm run dev
```

Open <http://localhost:3000>. That is all a backtest needs.

To anchor results on Solana devnet as well:

```bash
npm run keypair              # writes a devnet keypair to .env.local and prints its address
```

Send that address free test SOL at <https://faucet.solana.com> (the app also tries an airdrop, which the public faucet
often refuses), then restart.

```bash
npm test                     # engine tests, including two real pools
npm run typecheck
npm run lint
```

## How the CoinGecko API is used

All market data comes from CoinGecko. Calls are made on the server only; the key never reaches the browser.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/pools/megafilter` | The sample: pools a DEX created on one day, listed by pool-age window |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour}` | Each pool's candles from birth, which the engine replays |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/day` | The last day a dead pool traded |
| `GET /onchain/networks/solana/tokens/{address}/info` | Token details in the graveyard |

A run of 100 pools takes about 115 requests. Requests are spaced to stay under 500 a minute, retried with backoff on
429, and cached (10 minutes for listings, a day for past candles and token details).

## How Solana is used

- After a run, **Anchor** writes a memo to **devnet**: the SHA-256 of the result, the settings needed to re-run it, and
  the headline numbers.
- The app then **reads the transaction back** and checks that the stored memo matches.
- The **Anchored** page has no database. It lists the anchor key's own transactions from chain.
- **Re-run and verify** runs the stored settings again and compares the new hash with the one on chain.

The server only signs memos it computed itself (the run returns an HMAC the anchor route checks), refuses any RPC that
is not devnet, and never touches mainnet.

**An anchored example.** The default run (launch sniper, PumpSwap pools born 15 Sep 2025) was anchored on devnet by
`DnH6Fc7cmCzrMXpLF973GyqTUwycNrp6E9kCDRGFKGXi`: [transaction
`4nuuvXNv…bhmiQah`](https://explorer.solana.com/tx/4nuuvXNvCeKLiL3Wo4eZEs4yD61yyUpjyD3TcjKv8R8hdxgpZaycj6xfUg1sFGSwSADa1fUbWK5webdoxbhmiQah?cluster=devnet).
Its memo holds the result hash, `full=-64.51`, `surv=4.03` and `dead=82/100`. Reading the transaction back returned the
same memo, and re-running the stored settings reproduced the same hash.
