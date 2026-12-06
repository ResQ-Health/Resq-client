# Environment Variables Setup Guide

## Environment-specific API and database targets

The frontend uses the local Vite proxy target from `VITE_DEV_API_TARGET` while running in development. The local frontend port defaults to `5174` and can be set with `VITE_DEV_PORT`. Production builds use `VITE_API_URL`, which must be configured in the production build environment. Vite's `.env.development` and `.env.production` files can hold these values separately.

The backend prefers `MONGODB_URI_DEVELOPMENT` outside production and `MONGODB_URI_PRODUCTION` when `NODE_ENV=production`. Existing deployments can continue to use `MONGODB_URI` as a fallback, but local development should use a separate development database URI rather than sharing production data. Frontend links in backend emails and payment callbacks use `DEV_FRONTEND_URL` in development and `PRODUCTION_FRONTEND_URL` in production.

## OTP delivery with Reawap WhatsApp

OTP delivery defaults to email. To send OTPs over WhatsApp, set these variables in the server's ignored `server/.env` file or in your deployment's server environment:

```env
OTP_DELIVERY_CHANNEL=whatsapp
REAWAP_API_KEY=your_rotated_Reawap_API_key
PHONE_DEFAULT_COUNTRY=NG
```

Reawap requires a linked, connected WhatsApp number and uses `POST https://reawap.com/api/v1/messages` with a Bearer API key. Patient and provider phone numbers are normalized to international format (E.164). Signup asks users to select their country; `PHONE_DEFAULT_COUNTRY` is only a fallback for legacy/local-format numbers that do not include a country code. Phone verification codes are sent to WhatsApp.

## Global phone uniqueness migration

Before deploying the global unique phone index, back up the database and run the migration against the new server code. It first runs as a dry run and reports invalid or duplicate numbers without changing data:

```sh
npm --prefix server run migrate:phone-uniqueness
```

Resolve any reported invalid numbers or duplicates, then apply the normalization and index changes:

```sh
npm --prefix server run migrate:phone-uniqueness -- --apply
```

The migration normalizes existing account and pending-registration phone numbers, aligns linked provider profile numbers with their account phone, initializes legacy phone-verification status as unverified, and replaces the patient-only unique index with a global unique index. Users must verify their number at login before using protected account features.

Check that the sending number is connected with:

```sh
curl https://reawap.com/api/v1/number \
  -H "Authorization: Bearer $REAWAP_API_KEY"
```

See the [Reawap API documentation](https://reawap.com/docs) for message status, rate limits, and error responses. Keep the key server-side; never put it in a frontend `VITE_` variable or commit it. The API key shared in chat should be revoked and replaced before use.

To keep email delivery, set `OTP_DELIVERY_CHANNEL=email` (or leave it unset).

## FRONTEND_URL Configuration

The `FRONTEND_URL` environment variable is used for generating links in emails (password reset, OTP, etc.). It should be set differently for each environment.

### Local Development

In your local `.env` file:

```env
FRONTEND_URL=http://localhost:3000
```

### Staging Environment

In your staging environment (e.g., Render, Heroku, etc.):

```env
FRONTEND_URL=https://resq-client.vercel.app
```

### Production Environment

In your production environment, set the production frontend URL:

```env
FRONTEND_URL=https://resq-client.vercel.app
```

**Note:** If you have a separate production domain, use that instead. For example:
```env
FRONTEND_URL=https://app.resqhealth.com
```

**Important Notes:**
- Do NOT include a trailing slash (`/`) at the end
- Use `https://` for production/staging
- The code will automatically append the path (e.g., `/reset-password?token=...`)

### How It Works

The password reset email will use this URL to generate the reset link:

```
{FRONTEND_URL}/reset-password?token={token}
```

**Examples:**
- Local: `http://localhost:3000/reset-password?token=abc123`
- Staging: `https://resq-client.vercel.app/reset-password?token=abc123`
- Production: `https://resq-client.vercel.app/reset-password?token=abc123` (or your production domain)

### Setting in Render

#### For Staging Environment:
1. Go to your Render dashboard
2. Select your **staging** service
3. Go to **Environment** tab
4. Add or update `FRONTEND_URL`:
   ```
   FRONTEND_URL=https://resq-client.vercel.app
   ```
5. Save and redeploy

#### For Production Environment:
1. Go to your Render dashboard
2. Select your **production** service
3. Go to **Environment** tab
4. Add or update `FRONTEND_URL`:
   ```
   FRONTEND_URL=https://resq-client.vercel.app
   ```
   (Or your production domain if different)
5. Save and redeploy

### Setting in Other Platforms

**Heroku:**
```bash
heroku config:set FRONTEND_URL=https://resq-client.vercel.app
```

**Vercel/Netlify (if running serverless):**
Add to your environment variables in the dashboard.

**Docker:**
```dockerfile
ENV FRONTEND_URL=https://resq-client.vercel.app
```

### Environment Files

Example environment files are provided:
- `.env.staging.example` - Template for staging environment
- `.env.production.example` - Template for production environment

**Note:** Never commit actual `.env` files with real credentials to version control.

### Verification

After setting the environment variable, you can verify it's working by:

1. Requesting a password reset
2. Checking the server logs - you should see:
   ```
   [Password Reset Email] Using frontend URL: https://resq-client.vercel.app
   ```
3. Checking the email - the reset link should use the correct URL

### Quick Setup Checklist

**For Staging:**
- [ ] Set `FRONTEND_URL=https://resq-client.vercel.app` in staging environment
- [ ] Verify in server logs after deployment
- [ ] Test password reset email

**For Production:**
- [ ] Set `FRONTEND_URL=https://resq-client.vercel.app` (or production domain) in production environment
- [ ] Verify in server logs after deployment
- [ ] Test password reset email
- [ ] Ensure all other production environment variables are set correctly

### Troubleshooting

**Issue: Still seeing localhost in emails**
- Check that `FRONTEND_URL` is set in your production environment
- Restart your server after changing environment variables
- Check server logs to see what URL is being used

**Issue: Double slashes in URL**
- Make sure `FRONTEND_URL` doesn't have a trailing slash
- The code automatically handles this, but it's best practice to omit it

**Issue: Wrong URL in emails**
- Verify the environment variable is set correctly
- Check that you're looking at the right environment (staging vs production)
- Check server logs for the actual URL being used

