# Our Wheel

A private Wheel of Life for David and Ioana. Once a week each of you logs in with a PIN, scores nine areas of life and picks a small effort for the week ahead.

Next.js, Tailwind CSS and Upstash Redis. Nothing else is needed to run it.

## Shared database

The app uses the same Redis database as the habit tracker, and only touches keys that start with `wol:`.

| Where it runs | Prefix |
|---|---|
| Production on Vercel | `wol:` |
| Your computer and Vercel previews | `wol:dev:` |

All keys are built in `lib/keys.ts`. Keep it that way.

## Run it locally

You need Node.js 22.18 or newer.

1. Install the packages:
   ```
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill it in. Each PIN is 4 to 12 digits, and the two must differ. Longer PINs are much harder to guess. To make a `SESSION_SECRET`:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Start the app at http://localhost:3000:
   ```
   npm run dev
   ```

To fill the development data with 12 weeks of examples, run `npm run seed`. It replaces those weeks under `wol:dev:` and refuses to run against production.

Checks: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Deploy to Vercel

1. Push this repository to GitHub and import it in Vercel as a **new** project.
2. In Vercel, open **Storage**, choose the Upstash Redis database that the habit tracker uses, and connect it to the new project. Do not create a new one. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`. If you set a custom prefix while connecting, the names change and the app will not find them.
3. In the project's **Settings > Environment Variables**, add `DAVID_PIN`, `IOANA_PIN` and `SESSION_SECRET`.
4. Redeploy, because variables only apply to new deployments.

If every login is refused, look in the Vercel logs for a line that starts with `[config]`. It names the variable that is wrong, but never its value.

Changing `SESSION_SECRET` logs both of you out. Changing a PIN does not log anyone out.

## Install it on a phone

- **iPhone:** open the site in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the site in Chrome, open the menu, then tap **Add to Home screen** or **Install app**.

It needs an internet connection. An unfinished check-in is kept on the device until you save it or log out.
