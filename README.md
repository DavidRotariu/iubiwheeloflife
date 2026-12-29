# Our Wheel

A private Wheel of Life for David and Ioana. Once a week each of you logs in with a PIN, scores the nine areas of the wheel and then Joy, and picks a small effort for the week ahead.

Next.js, Tailwind CSS and Upstash Redis. Nothing else is needed to run it.

## Shared database

The app uses the same Redis database as the habit tracker, and only touches keys that start with `wol:`.

| Where it runs | Prefix |
|---|---|
| Production on Vercel | `wol:` |
| Your computer and Vercel previews | `wol:dev:` |

All keys are built in `lib/keys.ts`. Keep it that way.

The habit tracker has no key that starts with `wol:`. Its backup script copies the whole database, so its backup files will also hold your check-ins.

## Joy

Joy is a slice beside the wheel, not a tenth area on it. It never counts in the Work, Relationships or Health averages. Check-ins from before Joy was added stay as they are and show "No Joy score that week". Editing one asks for the missing score.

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

## Checks

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run lint`, `npm run typecheck`, `npm run build` | The usual |
| `npm run check:redis` | Writes, reads, expires and deletes one temporary key and one temporary hash under `wol:dev:healthcheck:`, with the real variables in `.env.local` |
| `npm run test:e2e` | Whole journeys in Safari's engine at iPhone sizes and in Chrome on a desktop. Needs a fresh `npm run build`. Uses a database in memory, never the real one |
| `npm run screenshots` | Pictures of every screen in `screenshots/`, also after a fresh build |

Run `npx playwright install webkit chromium` once before the last two. They run WebKit on your computer, which is close to an iPhone but is not one. For that there is [a checklist for your own phones](docs/iphone-checklist.md).

## Try it on your phones before deploying

The phone and the computer must be on the same Wi-Fi.

1. Run `npm run dev`. It prints a **Network** address, for example `http://192.168.1.3:3000`. If your computer has several, run `ipconfig` and take the IPv4 address of the Wi-Fi adapter.
2. If Windows asks whether Node.js may use the network, allow **private** networks only.
3. Open that address in Safari on the phone.

This uses the development data under `wol:dev:`. If the page opens but nothing reacts, the address is missing from `allowedDevOrigins` in `next.config.ts`. That setting only affects development. Stop the server when you are done, because the connection is not encrypted.

## Deploy to Vercel

1. Push this repository to GitHub and import it in Vercel as a **new** project.
2. In Vercel, open **Storage**, choose the Upstash Redis database that the habit tracker uses, and connect it to the new project. Do not create a new one. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`. If you set a custom prefix while connecting, the names change and the app will not find them.
3. In the project's **Settings > Environment Variables**, add `DAVID_PIN`, `IOANA_PIN` and `SESSION_SECRET`.
4. Redeploy, because variables only apply to new deployments.

If every login is refused, look in the Vercel logs for a line that starts with `[config]`. It names the variable that is wrong, but never its value.

Changing `SESSION_SECRET` logs both of you out. Changing a PIN does not log anyone out.

## Install it on a phone

- **iPhone:** open the site in Safari, tap Share, then **Add to Home Screen**. The Home Screen app keeps its own storage, separate from Safari. So you log in once more there, and a check-in you started in Safari does not appear in it. Finish that one in Safari.
- **Android:** open the site in Chrome, open the menu, then tap **Add to Home screen** or **Install app**.

It needs an internet connection. An unfinished check-in is kept on the device until you save it or log out.
