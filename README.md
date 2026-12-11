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
