TRADER SCHEME.COM — STATIC DEMO

Publish:
1. Open https://app.netlify.com/drop
2. Upload trader_scheme_site.zip (or the index.html file).
3. Netlify will publish a public preview URL ending in netlify.app.
4. Create/sign into a Netlify account to claim and manage the site.

This is a demonstration only. It has no live M-Pesa integration, real customer accounts,
authentication, broker connection, deposits, withdrawals, or investment functionality.
Do not accept customer funds or advertise investment services until legal/regulatory
requirements and any required CMA permissions have been confirmed.

TRADE ANALYSER
The "Trade analyser" tab sends a single trade or a pasted trade history to /api/analyse-trade
(netlify/server/index.mjs), which uses Netlify AI Gateway to return an educational review.
It never gives buy/sell signals or forecasts. The site is now deployed from Git (publish dir: public/).
