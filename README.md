# Wandesk Apps

Open-source desktop applications forked and refactored for the **Wandesk 2.0** Cloud Desktop (`window.wandesk` native SDK).

## Architecture Principles

- **Native Wandesk SDK (`/apps/wandesk-sdk.js`)**: Zero external shims; all apps directly use `window.wandesk` (`fs`, `kv`, `auth`, `ai.run` / `ai.chat`, `ui`, `i18n`, `app.expose`).
- **Apps are Apps, Chat is Chat**: Embedded AI chat sidebars and floating FABs are removed at the source level. Unified window-level AI assistance lives in the OS Window AI Sidebar, while in-app atomic AI features create persistent tasks in the OS **AI Task Manager**.
- **10-Language Localization**: Every app ships with localized dictionaries (`locales/<lang>.json`) supporting `zh-CN`, `zh-TW`, `en`, `ja`, `ko`, `es`, `fr`, `de`, `pt`, `ru`.
- **Open Source**: Root license is MIT; individual app licenses (MIT / AGPL-3.0) are preserved in `apps/<appId>/LICENSE`.

## Scripts

- `node scripts/migrate-to-wandesk.mjs` — Migrate source references from Puter SDK to native `window.wandesk`.
- `node scripts/generate-locales.mjs` — Generate 10-language UI dictionaries for apps using Kimi CLI.
- Build the shell and SDK in the sibling `wandesk-next` checkout with `npm run build`. Run `node scripts/build-and-publish.mjs --skip-upload [appIds...]` here to generate app packages locally. Each package includes its runtime, `APP.md`, locale dictionaries and a release manifest.
- `node scripts/build-and-publish.mjs --upload-only [appIds...]` verifies the packaged files, uploads them under their immutable release prefix and updates the app's `current` pointer after every upload succeeds.
- An editor can expose a function with `wandesk.app.expose(fs => ({ ... }))` to use the filesystem supplied for each invocation. Explicit saves through this object carry the initiating task identity. The global `window.app` continues to operate on behalf of the editor user.

## Embedded AI Chat Removal Record (Verified)

Among the original 50 forked apps, **10 apps** previously shipped with embedded AI chat panels:

- **Office (4)**: `presentation`, `spreadsheet`, `documents`, `whiteboard`
- **Creative & Engineering (6)**: `3d`, `parametric`, `photo-studio`, `video-studio`, `building-design`, `audio-studio`

Full-repo verification confirmed that **10/10 embedded AI chat sidebar UI files have been completely removed at the source level**, retaining only headless underlying tool engines exposed via `wandesk.app.expose` for direct code execution (`desktop_app_run`) from the OS-level Assistant.
