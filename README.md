# VanityPool

**A Solana DEX strategy backtester that includes the pools that died.**

Most backtests sample pools that still exist, which flatters every strategy. VanityPool picks pools by the day they
were **created**, never by how they are doing now, and replays your rules on all of them.

Built for the Long Tail hackathon (CoinGecko API × Superteam), Trading &amp; Financial Markets track.

**The example run:** 100 PumpSwap pools born on 15 September 2025, buying each in its first hours. On survivors only
the strategy returns **+4.03%** (18 trades). On every sampled pool it returns **−64.51%** (33 trades). This is the
sharpest of the three built-in rules; waiting six hours for a breakout gives +3.09% against +2.46%.

![A run on every sampled pool, with the cohort map below the chart](docs/screenshots/results.png)

| Landing | Builder |
| --- | --- |
| ![Landing page](docs/screenshots/landing.png) | ![Strategy builder](docs/screenshots/builder.png) |

![The graveyard of dead pools](docs/screenshots/graveyard.png)

![Anchored results, read from Solana devnet](docs/screenshots/anchored.png)

## Design

- **The cohort map** is the signature graphic: one tile per sampled pool, in the order the pools were born. Dead pools fade to a dark tile with a red cross, survivors turn mint green, and a sand ring marks the pools the rules bought. It is drawn from the run's own data on the landing page, the run page and the loading screen. Nothing on the landing page is placeholder: the figures come from a real example run and the latest anchor is read from devnet.
- **Dex** is the guide: a small green dinosaur modelled and rendered as 3D art for this project (three.js, see `tools/dino` and `docs/ART-3D.md`), six poses for five moods. It stands in the landing hero and parks in a corner everywhere else, turning toward the pointer on a perspective. It speaks once per page as a small "Dex has a tip" chip, opens a tip only when clicked, takes no focus, and can be switched off from the footer. Its tips come from the page's real state (a validation error, how many trades a run made, whether a re-run verified).
- **Black, white and one cursive hand:** Instrument Serif for headings, and Great Vibes, a cursive hand, with a drawn underline for every emphasised word. Night is near-black with white type, Daylight is soft white with black ink, and colour appears only where it carries data: emerald for survivors, rose for the dead.
- **Liquid glass:** cards, the navigation, buttons and chips are translucent surfaces that blur and saturate the coloured light behind them, with a specular sheen and a bright rim. They fall back to solid surfaces where `backdrop-filter` is missing or reduced transparency is requested.
- **Cursor:** on devices with a mouse, a gold point and a trailing ring that swells into a glass lens over links, a light that follows the pointer across the glass, a rim that turns toward it, magnetic buttons and a tilting hero card. All of it is off on touch screens and with reduced motion, and the native cursor is never hidden.
- **Night and Daylight** themes use CSS variables. The default follows the system, the toggle reveals the other theme as a circle growing from the button, and the choice is stored in the browser. Chart colours follow the theme.
- **Page transitions** sweep a grey gradient over the screen while the next route loads, then lift away. They are skipped with reduced motion.
- Type never goes below 14px, and on phones the navigation becomes a floating bar at the bottom.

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
| `GET /onchain/networks/solana/pools/multi/{addresses}` | The recorded sample, reloaded to verify an anchor |

A run of 100 pools takes about 115 requests. Requests are spaced to stay under 500 a minute, retried with backoff on
429, and cached (10 minutes for listings, a day for past candles and token details).

## How Solana is used

- After a run, **Anchor** writes to **devnet**: a memo with the SHA-256 of the result, the settings needed to re-run it
  and the headline numbers, plus the addresses of every sampled pool (20 per memo), keyed by that hash.
- The app then **reads the transaction back** and checks that the stored memo matches.
- The **Anchored** page has no database. It lists the anchor key's own transactions from chain.
- **Re-run and verify** reads the pool list back from chain, replays the stored settings on exactly those pools, and
  compares the new hash with the anchored one. If devnet cannot be read, the run stops and says so.

The server only signs memos it computed itself (the run returns an HMAC over the memo and pool list, which the anchor route checks), refuses any RPC that
is not devnet, and never touches mainnet.

**An anchored example.** The default run (launch sniper, PumpSwap pools born 15 Sep 2025) was anchored on devnet by
`DnH6Fc7cmCzrMXpLF973GyqTUwycNrp6E9kCDRGFKGXi`: [transaction
`4nuuvXNv…bhmiQah`](https://explorer.solana.com/tx/4nuuvXNvCeKLiL3Wo4eZEs4yD61yyUpjyD3TcjKv8R8hdxgpZaycj6xfUg1sFGSwSADa1fUbWK5webdoxbhmiQah?cluster=devnet).
Its memo holds the result hash, `full=-64.51`, `surv=4.03` and `dead=82/100`. Reading the transaction back returned the
same memo, and replaying its recorded pools reproduces the same hash.

## Method

The engine is a pure function in [`lib/engine`](lib/engine/engine.ts).

- **Sample.** Pools one DEX created on one UTC day, spread across twelve two-hour windows. No filter uses today's
  liquidity or volume.
- **No look-ahead.** A signal is read on a candle's close and filled at the open of the next candle that traded.
  Candles under $1 of volume are ignored.
- **Costs on every fill.** The full pool fee, slippage, and price impact of `order size ÷ signal candle volume`. Orders
  are also capped at a share of that volume.
- **Death.** A position with no trade for 48 hours is written off at zero. A 99% fall from entry also ends it as a death.
- **Equity** is what open positions could be sold for, so one thin price spike cannot inflate the curve.
- **Survivors only** drops pools that went silent in their window or hold under $1,000 today, then runs the same rules.
- **Hash** covers the settings, pool addresses, trades and equity curve. It leaves out which pools are dead today,
  because that changes over time.

## Limits you should know

- **A fresh run is not frozen.** CoinGecko drops pools from its filtered listing over time: on 11 Dec 2026 nine pools
  born 15 Sep 2025 vanished from it within half an hour, although they and their candles were still served by address.
  A new run can therefore sample slightly different pools and return different figures. That is why anchors record
  their pool list. Verification still depends on CoinGecko serving the same candles for those pools.
- The cohort listing is checked against the hour window each request asked for, and a reply holding another window's pools is retried, then fails loudly. These age-filtered queries are never cached by Next.js, because two hours later the same URL means different pools.
- **The sample is only what CoinGecko still lists.** Pools dropped from its index cannot be sampled, so real losses
  may be worse than shown. Some days have far fewer pools listed than others.
- **One day, one regime.** Every pool in a run was born on the same day and followed for at most 30.
- **Few trades.** Selective rules can produce under 30 trades. The results page says so, and says when one trade
  carries the whole return.
- **Costs are assumptions.** Fee and slippage are inputs, not measured from the pool.
- **Hourly candles hide the path inside the hour.** Stops and targets act on closes, so exits can be far from the level.
- **Token names are written by their creators** and can be offensive.
- **Rate limits are per server instance.**

## Deploy on Vercel

Import the repository, then add `CG_API_KEY` and, for anchoring, `SOLANA_ANCHOR_KEYPAIR` (and optionally
`SOLANA_RPC_URL`) as environment variables. A backtest streams its progress from one request, which fits within the
300-second function limit.

---

Data by [CoinGecko](https://www.coingecko.com). A simulation on past data, not financial advice.
