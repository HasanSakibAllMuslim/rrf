# Retina Unified Workspace

A single web application that combines the **Retina Student Name Finder** and the **Retina Private Result Dashboard** in one shared shell. Use the top navigation to switch between the two original workspaces.

## Render deployment

Create a Render **Web Service** connected to `HasanSakibAllMuslim/rrf`.

- **Runtime:** Node
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Node version:** 22.12 or newer (22 LTS recommended)

Set these environment variables in Render:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `RETINA_API_BASE_URL` | `https://api.result.retinabd.org` |
| `RETINA_MASTER_PASSWORD` | Your authorized Retina master password |
| `DASHBOARD_SESSION_SECRET` | A long random secret (32+ characters) |
| `ADMIN_DASHBOARD_PASSWORD` | Optional initial dashboard admin password |

Render supplies `PORT`; do not hardcode it in the Render dashboard. The gateway listens on `PORT` and runs the two original API servers internally on ports 3101 and 3102.

## Browser-close session behavior

Both original applications now issue **browser-session cookies** (no persistent `Max-Age` or `Expires`). Closing the browser normally ends the browser session; opening the site again requires signing in with the Master Password. The server-side session records still retain their original expiry/validation behavior. Browser session restoration features may restore session cookies after a crash or when the browser is configured to reopen previous tabs.

## Upload to the existing GitHub repository

1. Extract this ZIP.
2. Double-click `UPLOAD_TO_GITHUB.bat`.
3. Confirm the prompt and complete GitHub authentication if requested.
4. The script clones `https://github.com/HasanSakibAllMuslim/rrf`, mirrors this project into the clone while preserving `.git`, commits, and pushes.

The script excludes `.env`, `.env.local`, `node_modules`, and `dist`. Never commit real passwords or secrets. Configure secrets in Render Environment instead.

## Local development (for later)

1. Install Node.js 22.12+.
2. Copy `.env.example` to `.env` and set the required secrets.
3. Run `npm install`.
4. Run `npm run dev` for the Vite frontend only. For the full application including both APIs, use `npm run build` followed by `npm start`.

## Architecture

- `src/name-finder/` — original Student Name Finder frontend.
- `src/private-dashboard/` — original Private Result Dashboard frontend.
- `name-finder-backend/` — original Name Finder Express backend and its supporting source.
- `private-dashboard-backend/` — original Private Dashboard Express backend and its supporting source.
- `gateway.mjs` — one public HTTP entry point, static frontend server, and API reverse proxy.

The two original backends are run as separate internal processes because both define overlapping API routes such as `/api/auth/login` and `/api/history`. The public API prefixes are isolated as `/api/namefinder/api/...` and `/api/dashboard/api/...`; the gateway strips the prefix before forwarding to each original backend. This avoids route collisions while keeping their business logic separate.

## Persistence note

Render's local filesystem may be ephemeral unless a persistent disk is attached. The private dashboard stores SQLite data at `private-dashboard-backend/data/dashboard.db`. For durable history and settings across redeploys, attach a Render persistent disk mounted at `/opt/render/project/src/private-dashboard-backend/data` (adjust the mount path if your Render service uses a different project root).
