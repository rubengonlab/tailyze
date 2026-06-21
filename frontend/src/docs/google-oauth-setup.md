# Configure Google OAuth 2.0

Steps to obtain Google credentials and enable Google login in Tailyze.

## 1. Create a project in Google Cloud

1. Go to [console.cloud.google.com](https://console.cloud.google.com/).
2. Project selector → **New Project** → name (e.g. `Tailyze-Auth`) → **Create**.

## 2. OAuth consent screen

1. Side menu → **APIs & Services** → **OAuth consent screen**.
2. User type: **External** → **Create**.
3. Fill in the required fields:
   - **App name:** `Tailyze`
   - **User support email** and **Developer contact:** your email address.
4. Click **Save and Continue** through the remaining steps (the default scopes already include `email`, `profile` and `openid`).

## 3. Generate credentials

1. Side menu → **Credentials** → **+ CREATE CREDENTIALS** → **OAuth client ID**.
2. Application type: **Web application**.
3. Assign an internal name (e.g. `Tailyze Backend`).

## 4. Redirect URI

Google blocks redirects to private IP addresses directly (Tailscale range `100.x.x.x`). Use `nip.io` as a DNS intermediary:

1. Under **Authorized redirect URIs** → **Add URI**.
2. Enter the URI using your node's IP on the Tailnet:

```
http://<YOUR_TAILSCALE_IP>.nip.io/api/auth/google/callback
```

Example:

```
http://100.67.136.109.nip.io/api/auth/google/callback
```

3. Click **Create** to finish.

## 5. Environment variables

Copy the generated keys to the backend `.env` file:

```env
ENABLE_GOOGLE_OAUTH=true
GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_REDIRECT_URI=http://<YOUR_TAILSCALE_IP>.nip.io/api/auth/google/callback
```
