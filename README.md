# Ledger

A double-entry ledger console: balances, charges, partial refunds and signed webhooks, with a total that has to read zero.

**Live demo:** https://ledger-web-gamma.vercel.app/

## What it does

- Shows accounts, balances and recent transactions for a demo business.
- Charges, refunds and payouts post as double-entry transactions: every posting has an equal and opposite side.
- A transaction that does not sum to zero is refused by the database, not by application code.
- Signed webhooks notify on state changes, retried with backoff.

## Stack

- Vanilla HTML, CSS and JavaScript. No framework, no build step, no dependencies.
- Self-hosted fonts in `assets/`.
- The demo API is a separate deployment; this repo is the console that talks to it.

## Run it locally

```bash
git clone https://github.com/KarimAbdelnasser/ledger.git
cd ledger
python3 -m http.server 8080     # or any static server
# open http://localhost:8080
```

The console points at the deployed demo API by default. To point it elsewhere, change the API base at the top of `app.js`.

## Screens

- **Overview**: balances, money in and out, and the sum-of-entries check.
- **Charges**: create a charge, watch the ledger post both sides.
- **Refunds**: partial and full refunds against an existing charge.
- **Webhooks**: the signed deliveries the API emitted for each event.

## Architecture

`index.html` holds the shell, `style.css` the design, `app.js` the screens and the calls to the API. State lives on the server; the console re-reads after every mutation so what you see is what the ledger holds. The invariant that matters is enforced in Postgres with a deferred constraint trigger on the postings of each transaction, which is why no code path above it can commit a transaction that does not balance.

## Tests and verification

The console is verified by hand against the API: create a charge, check both postings appear and the sum reads zero; refund part of it and check the balance moves by exactly that amount; attempt an unbalanced transaction through the API and confirm the database refuses it.

## Notes

- No credentials or card data anywhere; the demo is seeded.
