# Bali Website v19

Cloudflare-ready source for the ACM Group Bali Hub 2026 PWA.

## What v19 fixes

V19 contains the complete latest Bali Hub application and embeds the recovered
trip content directly in the deployable source. On first use, it automatically
repairs an empty or placeholder-filled `site_content` record so the website
opens with the correct:

- Six-day itinerary
- Ramada Encore accommodation details
- Seven team leaders and final group assignments
- Nine preparation topics
- ACM Group branding, assets and travel links
- Full Top Picks, communication hub and packing checklist

V19 is preconfigured to use the supplied existing Cloudflare storage:

V18 is preconfigured to use the supplied existing Cloudflare storage:

- D1 binding: `DB`
- D1 database ID: `ba867f0a-e33c-4834-9bf8-43b98febb543`
- R2 binding: `BUCKET`
- R2 bucket: `bali-photo-bucket`

There are no placeholder storage IDs and no resource-creation step during
deployment.

## Included

- Full Bali Hub website and mobile PWA
- Android install prompt and Apple “Add to Home Screen” guidance
- Offline app shell
- Trip Updates, whole-group chat and individual team chats
- Team Leader moderation using PIN `0987`
- In-app notification centre
- 20 MB photo intake with browser-side optimisation
- D1-backed messages, updates, likes and photo metadata
- R2-backed shared photo storage

## Git and Cloudflare deployment

Upload the **contents** of this folder to the root of your Git repository.

Use these exact Cloudflare build settings:

```text
Build command: npm run build
Deploy command: npm run deploy
Node version: 22
Root directory: /
```

Do not manually add duplicate `DB` or `BUCKET` bindings in Cloudflare’s build
settings. The project manages both bindings.

The deployment identity must have access to the existing D1 database and R2
bucket.

## First deployment result

Chats, Trip Updates and photo metadata use the configured D1 database. Shared
photos use `bali-photo-bucket`.

The first request also checks the stored trip content. If the D1 content is
empty or contains the old v18 placeholders, v19 replaces only that content row
with the bundled complete trip details. Existing chats, updates, notification
activity, photo metadata and R2 images are not deleted.

## Local verification

```bash
npm ci
npm run verify
npm run deploy
```

`npm run verify` checks TypeScript, lint, the production build, unique
Cloudflare bindings, rendered PWA metadata, service-worker behaviour and icon
dimensions.
