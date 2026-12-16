# Buddy AI server

This small server gives Buddy real AI answers (Claude) with kid-safe rules.
It keeps your API key secret: the website never sees it.

## Set it up (one time, about 10 minutes, a parent should do this)

1. **Get a Claude API key.** Sign in at https://platform.claude.com, add a payment method, and create an API key.
   Each message costs a fraction of a cent. Set a monthly spend limit there so it can never cost more than you want.
2. **Make a free Cloudflare account** at https://dash.cloudflare.com/sign-up.
3. Open PowerShell in this `buddy-server` folder and run these, one at a time:

   ```powershell
   npm install
   ```
   ```powershell
   npx wrangler login
   ```
   ```powershell
   npx wrangler secret put ANTHROPIC_API_KEY
   ```
   (paste your API key when it asks; it isn't shown on screen)
   ```powershell
   npm run deploy
   ```
4. The last command prints an address like `https://supercenter-buddy.yourname.workers.dev`.
5. In SuperCenter, sign in as the parent, open **⚙️ Settings → Buddy AI**, tick **Use the Buddy AI server**, paste the address, and tap **Save**.

## Good to know

- Only the SuperCenter website (and the local preview) can use the server.
- Buddy remembers the last 20 messages of a chat.
- Kids' private-info blocking and the word filter still run before anything is sent.
- If the server is off or busy, Buddy uses its built-in answers instead.
- The model is set in `src/index.js` (`claude-opus-5-5`).
