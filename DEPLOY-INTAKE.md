# Deploying the `/start/` intake form

This is one-time setup. The code is in the repo and Cloudflare Pages will pick it up
on push — but the form needs a D1 database, a Resend API key, and three env vars
bound to the Pages project before it works end-to-end.

Estimated time: 15–25 minutes.

---

## 0. Tools you'll need

```bash
npm i -g wrangler
wrangler login
```

(One-time. `wrangler login` opens a browser to authorize against your Cloudflare
account.)

---

## 1. Create the D1 database

```bash
cd "/Users/tom/Documents/Ilios HQ folder/website"
wrangler d1 create ilios-intake
```

This prints a `database_id` UUID. Copy it.

---

## 2. Bind D1 to the Pages project

In the Cloudflare dashboard → **Workers & Pages → ilios-website → Settings →
Functions → D1 database bindings**, click **Add binding** and set:

| Field         | Value                              |
|---------------|------------------------------------|
| Variable name | `DB`                               |
| D1 database   | `ilios-intake` (the one you just made) |

Do this for **both** the Production and Preview environments.

---

## 3. Run the schema migration against D1

```bash
wrangler d1 execute ilios-intake --remote --file=migrations/0001_init.sql
```

Verify:

```bash
wrangler d1 execute ilios-intake --remote --command="SELECT name FROM sqlite_master WHERE type='table';"
```

You should see `submissions` listed.

---

## 4. Get a Resend API key

1. Sign up at https://resend.com (free tier: 100 emails/day, 3,000/month — plenty for early intake).
2. Add and verify the sending domain: `ilios-llc.com`. Resend will give you 3 DNS records
   (SPF, DKIM, return-path). Add them in Cloudflare DNS for `ilios-llc.com`.
3. Wait for Resend to confirm the domain is verified (usually a few minutes).
4. Create an API key (Resend dashboard → API Keys → Create). Copy it.

---

## 5. Add env vars + secret to the Pages project

In Cloudflare dashboard → **Workers & Pages → ilios-website → Settings →
Environment variables**, set the following for **both** Production and Preview:

| Variable          | Type      | Value                                        |
|-------------------|-----------|----------------------------------------------|
| `RESEND_API_KEY`  | Secret    | (the key from step 4)                        |
| `NOTIFY_EMAIL`    | Plaintext | `info@ilios-llc.com` (where intake notifs go) |
| `FROM_EMAIL`      | Plaintext | `Ilios <info@ilios-llc.com>`                 |

(`FROM_EMAIL` must use a domain Resend has verified — i.e., `ilios-llc.com`.)

---

## 6. Trigger a redeploy

The next `git push` to `main` will redeploy with everything wired in. Or in the
Pages dashboard → **Deployments → Retry deployment** on the latest build.

---

## 7. End-to-end test

1. Open https://ilios-llc.com/start/ in a private window.
2. Fill out a test submission with your own email.
3. Submit. You should land on `/thanks/`.
4. Confirm: a notification email arrives at `info@ilios-llc.com`, and a confirmation
   arrives at the address you used.
5. Confirm the row landed in D1:
   ```bash
   wrangler d1 execute ilios-intake --remote --command="SELECT id, created_at, name, email, project_type FROM submissions ORDER BY id DESC LIMIT 5;"
   ```

---

## 8. Validate the structured data

While you're at it, run the homepage through Google's Rich Results Test:
https://search.google.com/test/rich-results?url=https://ilios-llc.com/

You should see **Organization**, **Service**, and (on essay pages) **Article**
schemas detected, with no errors.

---

## Local dev (optional)

If you want to run the function locally with Pages dev mode:

```bash
npx wrangler pages dev .vercel/output/static --d1 DB=ilios-intake
```

(Easier path: just deploy and test in production. The free tier handles it.)

---

## Notes on cost and limits

- Cloudflare Pages, Pages Functions, D1: well within free tier at any plausible
  early-stage volume. Hard limits are 100k function requests/day and 5 GB of D1
  storage — both irrelevant at our scale.
- Resend free tier: 100 emails/day, 3,000/month. Each submission sends 2 emails
  (notification + confirmation), so this covers 1,500 submissions/month.
- Domain verification on Resend requires 3 DNS records added to Cloudflare DNS.
  No cost.

---

## Where the code lives

- `src/pages/start.astro` — the form page
- `src/pages/thanks.astro` — success page
- `functions/api/intake.ts` — the Worker that handles POSTs, writes to D1, sends emails
- `migrations/0001_init.sql` — the D1 schema
- `src/styles/global.css` — `.intake-form` and `.start-cta` style blocks
