# Lakshya Netlify Demo

This is a standalone, static-exportable demo app. Its mock data and UI are isolated from the main frontend, backend, and browser extension.

## Run locally

```bash
npm install
```

On Windows PowerShell, start the demo with:

```powershell
$env:NEXT_PUBLIC_DEMO_MODE = "true"
npm run dev
```

Netlify reads the demo-mode setting from `netlify.toml`. For a local production build:

```bash
NEXT_PUBLIC_DEMO_MODE=true npm run build
```

The static site is generated in `out/`.

## Deploy as a separate Netlify site

Create a new Netlify site connected to the repository containing this folder. Set:

- **Base directory:** `frontend/netlify-demo` (relative to the repository root)
- **Build command:** `npm run build`
- **Publish directory:** `out`

The included `netlify.toml` sets the build command, publish directory, and `NEXT_PUBLIC_DEMO_MODE=true` for this site. If the repository root is already this folder, use `.` as the base directory instead.

The sample job, application, recruiter analytics, resume, portal, notification, tracker, rules, review, and settings views are navigable within the demo. Demo actions only update local screen state; they do not submit applications or modify real accounts.
