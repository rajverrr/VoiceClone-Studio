# Deploying VoiceClone Studio SaaS ($0/month Fixed Cost Stack)

Everything runs across four free/pay-as-you-go cloud tiers—your Mac is never used as a server.

## 1. Supabase (Auth, Postgres Credit Ledger & Private Storage — $0/mo)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql).
3. Link your project using `npx supabase` (no Homebrew install needed) and deploy the 4 Edge Functions:
   ```bash
   cd ~/voice
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy create-razorpay-order
   npx supabase functions deploy verify-razorpay-payment
   npx supabase functions deploy start-clone-job
   npx supabase functions deploy modal-webhook --no-verify-jwt
   ```

## 2. Modal Serverless GPU Worker ($0/mo + $30/mo Free Credits)
1. Create an account at [modal.com](https://modal.com) (Starter plan includes $30/mo free compute credits and scales to 0 GPUs when idle).
2. Generate two random secrets (`openssl rand -hex 32`) for `WORKER_AUTH_TOKEN` and `WORKER_WEBHOOK_SECRET`, then create the Modal secret and deploy (`.venv/bin/modal` is already installed):
   ```bash
   cd ~/voice
   .venv/bin/modal setup
   .venv/bin/modal secret create voiceclone-secrets \
     WORKER_AUTH_TOKEN=YOUR_RANDOM_AUTH_TOKEN \
     WORKER_WEBHOOK_SECRET=YOUR_RANDOM_WEBHOOK_SECRET
   .venv/bin/modal deploy cloud_worker/modal_app.py
   ```
3. Copy the printed `enqueue_job` HTTPS URL (`https://...modal.run`).

## 3. Connect Secrets in Supabase + Razorpay
1. Create a [Razorpay](https://razorpay.com) account (use Test Mode keys first, then switch to Live keys after KYC).
2. Set Edge Function secrets in Supabase:
   ```bash
   npx supabase secrets set \
     RAZORPAY_KEY_ID=rzp_test_xxxxx \
     RAZORPAY_KEY_SECRET=xxxxx \
     MODAL_WORKER_URL=https://YOUR_MODAL_ENQUEUE_URL.modal.run \
     WORKER_AUTH_TOKEN=YOUR_RANDOM_AUTH_TOKEN \
     WORKER_WEBHOOK_SECRET=YOUR_RANDOM_WEBHOOK_SECRET
   ```

## 4. Cloudflare Pages Frontend ($0/mo, Commercial Use Allowed)
1. Create `web-saas/.env` from `web-saas/.env.example`:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
   VITE_SUPPORT_EMAIL=support@yourdomain.com
   ```
2. Build & deploy to **Cloudflare Pages**:
   - Connect your GitHub repo on [pages.cloudflare.com](https://pages.cloudflare.com)
   - Set **Root directory:** `web-saas`
   - Set **Build command:** `npm run build`
   - Set **Build output directory:** `dist`
   - Add the `VITE_*` environment variables in Cloudflare Pages settings.
3. Add your deployed `https://your-site.pages.dev` URL under **Supabase → Authentication → URL Configuration → Redirect URLs**.
