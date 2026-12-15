# Wandesk Apps

Open-source desktop applications forked and refactored for the **Wandesk 2.0** Cloud Desktop (`window.wandesk` native SDK).

Thanks to [Puter and the Everything contributors](https://github.com/HeyPuter/everything) for the open-source applications this project builds on.

## Architecture Principles

- **Native Wandesk SDK (`/apps/wandesk-sdk.js`)**: Zero external shims; all apps directly use `window.wandesk` (`fs`, `kv`, `db`, `auth`, `ai.run` / `ai.chat`, `ui`, `i18n`, `app.expose`).
- **Apps are Apps, Chat is Chat**: Embedded AI chat sidebars and floating FABs are removed at the source level. Unified window-level AI assistance lives in the OS Window AI Sidebar, while in-app atomic AI features create persistent tasks in the OS **AI Task Manager**.
- **Localization**: Apps use English source strings, shared SDK dictionaries, and per-app dictionaries in `locales/<lang>.json`. Every app supplies Simplified and Traditional Chinese dictionaries.
- **Open Source & Upstream Attribution**: Root license is MIT; individual app licenses (MIT / AGPL-3.0) are preserved in `apps/<appId>/LICENSE`. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for the complete list of all **50 applications** derived from **Puter Technologies Inc.** (`HeyPuter/everything`, including 14 AGPL-3.0 and 36 MIT apps) and **11 applications** ported from **WanDesk Open Source** (`Sider-ai/wandesk`). In-app upstream branding was replaced with WanDesk for UX consistency and trademark clarity while keeping all modified source code public under each app's original license.

## Application databases

Each installation has a private SQLite database when the app uses `wandesk.db`. Declare `"database": true` in the store manifest to list the database at installation. Use local table names such as `contacts`. The desktop resolves the application ID from the calling window. Account sign-in is separate from private storage.

The 29 apps with a `help/database.md` topic document their tables, relationships and units there. See `shared/space.js` for transaction handling. Keep preferences in KV and attachments in the filesystem. Republishing preserves the database. Removing the app clears its database and private KV. To verify these apps locally, build them first and run `WANDESK_APP_BUILDS=../wandesk-apps npm test` in the sibling platform repository.

## Scripts

- `node scripts/generate-locales.mjs` — Generate 10-language UI dictionaries for apps using Kimi CLI.
- Run `node scripts/build-and-publish.mjs --skip-upload [appIds...]` with Node 22+ to build independently. The platform serves the SDK, runner and shared dictionaries under the release's virtual `runtime/` URL and injects content hashes into HTML. The package contains no private runtime files.
- Each `apps/<id>/wandesk.app.json` declares the application. The initial store selection and ordering live in `scripts/catalog.json`. Use `node scripts/build-and-publish.mjs --catalog-only` to generate `dist/manifests.json` and `dist/store-apps.sql`. Copy the generated SQL to the platform's deploy directory. Sync preserves existing store decisions.
- `node scripts/build-and-publish.mjs --upload-only [appIds...]` verifies the packaged files, uploads them under their immutable release prefix and updates the app's `current` pointer after every upload succeeds.
- An editor can expose a function with `wandesk.app.expose(fs => ({ ... }))` to use the filesystem supplied for each invocation. Explicit saves through this object carry the initiating task identity. The global `window.app` continues to operate on behalf of the editor user.

## Embedded AI Chat Removal Record (Verified)

Among the original 50 forked apps, **10 apps** previously shipped with embedded AI chat panels:

- **Office (4)**: `presentation`, `spreadsheet`, `documents`, `whiteboard`
- **Creative & Engineering (6)**: `3d`, `parametric`, `photo-studio`, `video-studio`, `building-design`, `audio-studio`

Full-repo verification confirmed that **10/10 embedded AI chat sidebar UI files have been completely removed at the source level**, retaining only headless underlying tool engines exposed via `wandesk.app.expose` for direct code execution (`desktop_app_run`) from the OS-level Assistant.
