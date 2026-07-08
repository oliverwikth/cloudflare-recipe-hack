# Recipe Keeper

Full-stack Cloudflare app for importing recipe URLs into one normalized collection.

## Stack

- Workers API backend
- Browser Run screenshot + rendered content capture
- Workers AI JSON extraction
- KV screenshots (R2-ready once R2 is enabled on the account)
- D1 recipe metadata
- Workers Assets frontend

## Local

```sh
npm install
npm run typecheck
npm run dev
```

Browser Run Quick Actions need remote dev, so `npm run dev` uses `wrangler dev --remote`.

## Deploy

```sh
npm run deploy
```

Wrangler auto-provisions the D1 and KV bindings from `wrangler.jsonc` when supported.

```sh
npx wrangler d1 create recipe-keeper-db
npx wrangler kv namespace create SCREENSHOTS
```

Then copy returned ids into `wrangler.jsonc`, and deploy again.
