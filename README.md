# Room on Glass

See how much room an open trade still has, in one glance, from the public record.

This is a read-only Even G2 app for the official Heads Up: Even Realities hackathon (Crypto & DeFi track, Hyperliquid). It does not place a trade, hold money, or give advice. If the public record cannot be read, the app says so and does not invent a number. If an address has more than one open trade, only the tightest one is shown.

## What is live

- The public website: paste a public address and the glasses view updates from the official public record. https://roomonglass.vercel.app/
- The glasses app, which runs in the official Even Hub simulator. No glasses are required. The glance is a large remaining-room number, the coin, and a close-out price. Legal sentences stay off the glass.
- A read of the official public Hyperliquid info API. The website may offer a public example address to paste. That address is not the default result; the glasses stay empty until a lookup runs.

## What is not live

- Placing or cancelling a trade
- Holding money
- Alerts after you look away
- Any private account login

## How the rule works

1. You paste a public wallet address on the phone companion page (or the public website).
2. The app asks the official public Hyperliquid record for that address’s open trades and the current public prices.
3. It measures remaining room as a share of the current public price, using the public close-out price.
4. It shows only the tightest open trade, as a large remaining-room number (and a bar on the website).
5. If a needed public number is missing, or the record cannot be read, the glasses show a dash and do not invent a number.

## Run the glasses app in the official simulator

```bash
cd g2-app
npm install
npm run dev
```

In a second terminal:

```bash
cd g2-app
npx evenhub-simulator http://localhost:5173
```

Tap the simulator canvas to refresh. Double-tap to leave (the system exit confirmation should appear).

No Even G2 glasses are required. Official docs: https://hub.evenrealities.com/docs/get-started/quickstart/first-app

## Tests

```bash
node --test lib/room.test.mjs
```

These tests check the room math, the “show the tightest trade” rule, the short glasses glance, and that a failed public lookup does not invent a number.

## Honesty about existing work

This project was built during the official Heads Up build week (23–29 November 2026). It uses the official Even Hub minimal template and the public Hyperliquid info API. It does not reuse a prior product under a new name.

## License

MIT
