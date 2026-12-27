# Contributing

Use a topic branch and describe the behavior change and checks you ran. Never include sign-in links, credentials, personal conversation history or unredacted logs.

- Keep English and Brazilian Portuguese panel labels together in `strings.ts`.
- Follow the plugin lifecycle rules below.
- Keep the package and manifest versions aligned and update the changelog.
- Run `npm run check` for portable checks. CI runs these checks without a Pi.
- For integration tests, set `PI_ROAM_ROOT` to an unmodified Pi Roam 1.11.0 or 1.12.0 distribution containing `apps/roam`, `packages` and `node_modules`. Run `npm test` with the supported Node runtime. It stages a folder source, evaluates both facets, and uses temporary SQLite databases and a simulated provider. It does not start a server.
- Pi Roam is a peer supplied by the host. The integration suite uses the distribution directly rather than asking npm to resolve a second host installation.

## Formatting

Run `npm run format:write` to format TypeScript, TSX, JavaScript modules and CSS. Run `npm run format:check` to verify without writing. Both commands use the exact Prettier version in `package.json` via `npx` (the first run needs npm registry access). No local Pi Roam install or runtime dependency is needed for formatting.

Use the defaults except for a 120-column target and disabled embedded-language formatting to leave fixture strings alone. Keep the comments inside registration arrays: they preserve one contribution per line for the removal tests. After updating Prettier, run the writer twice, confirm the second pass changes nothing, then check formatting and run the removal matrix.

## Browser tests

With the same distribution, provide Playwright and Chromium (optionally specify their paths in `PLAYWRIGHT_ENTRY` and `CHROMIUM`). Neither is a plugin dependency.

- `npm run test:browser` exercises the plugin's React controls on synthetic host DOM, including repeated messages, streaming and teardown.
- `npm run test:e2e` starts a temporary Pi and a loopback-only fake provider. It installs the plugin from a disposable folder and drives Chromium through branching, provider context isolation, a native history read, model selection, language, renaming, session navigation and removal/reinstallation. Run on a test machine without inherited device policies. The temporary server still runs as the current OS user.

## Continuous integration

Every push runs `npm run format:check`, `npm run check` and the portable removal matrix. Pull requests, pushes to `main` and manual runs also execute two independent compatibility jobs on Ubuntu, one per supported Pi Roam version. Each reports strict TypeScript, SQLite integration, browser, E2E and the full removal/history matrix as separate steps. A failed step fails its job. A skipped step is **not** a pass. Review both host jobs before merging; a green branch push alone is insufficient.

The compatibility jobs use the Node version from `.node-version`, published host packages and Playwright's matching Chromium headless shell. The two lockfiles in `.github/ci/` are generated fixtures, not runtime dependencies. The workspace holds the host dependencies **above** the plugin checkout. Directory links expose the same `apps/roam` and `packages/*` paths as a local distribution without patching installed files. See `.github/workflows/check.yml` for the exact commands to run in a clean workspace with a `plugin/` checkout.

When updating the host matrix, regenerate each lockfile alongside its manifest with `npm install --package-lock-only --ignore-scripts`. Verify the host version and rerun the source preview E2E scenario. The 1.11.0 fixture pins `marked-cjk-friendly` to 0.1.3 within its allowed range: 0.1.4 leaves literal `**bold**` in the preview with that host's Markdown parser. The 1.12.0 parser pins 0.1.3 itself. This fixes the test environment, not arbitrary external Pi installations.

## Architecture: self-contained and reversible

Installation through Pi Roam must be sufficient to enable every feature. Removing the plugin must restore the original host behavior. Reinstalling must work without manual repair.

- Never edit or patch Pi Roam, its built-in plugins, or their files. No custom build, external launcher, machine-specific paths, or manual setup.
- Prefer public extension points. A plugin-owned adapter may use the DOM or an internal interface available to the plugin if necessary. Keep it isolated, check compatibility and permissions, and disable only the affected feature when unavailable. Never bypass the host loader or read private files from the installation.
- Scope UI changes to the plugin lifecycle. Remove injected elements, styles, listeners, observers, timers and pending work on teardown. Restore any affected native UI and avoid duplicate controls on remount.
- Removing behavior is separate from deleting user content. Never delete conversations as a side effect of unloading the plugin. Document any retained settings and data.

## Optional features

Keep feature-specific code, translations (`strings.ts` exporting `en` and `ptBR`) and tests in `features/<name>/`. Do not import a feature from core or from another feature. Compose only the relevant exports in `features-contract.ts` (wire schema and permissions), `features-worker.ts` (handlers) and `features-web.tsx` (optional UI slots and hooks). Keep web and worker dependencies separate. Core owns the default control and readers for persisted history.

The existing commands discover `tests/*.test.mjs` (portable node:test), `tests/*.integration.mjs` and `tests/*.e2e.mjs` inside each feature. Integration and standalone E2E modules default-export an async scenario receiving the shared fixture; an E2E scenario can return a post-reinstall check. Run one unit file with `node --test features/send-to-thread/tests/receipt.test.mjs`.

### Reversibility matrix

Run from the root of a full checkout. The commands never edit the checkout or the installed plugin.

```sh
npm run check                           # current tree, including dependency boundaries
npm run test:reversibility -- --portable # all configurations, portable checks only
npm run test:reversibility              # complete matrix plus history migration
```

The full command needs the same Pi Roam distribution, Playwright and Chromium as the integration and browser tests above. Use absolute paths for environment overrides. It runs the underlying test scripts serially, stops on the first failure and removes its temporary copies on exit. The section heading names the failing configuration. Do not treat a portable run as a full removal test.

| Configuration | Checks in the full run |
| --- | --- |
| All features | Metadata, translations, architecture, unit, SQLite integration, browser, E2E |
| Each feature removed in turn (six copies today) | Same suites, with scenarios from the remaining features |
| Core only | Same suites, without optional feature scenarios |
| Full → core-only reinstall | E2E with shared temporary history: existing title, normal composer, task links and isolated replies |

Each feature directory generates one omission case. The runner physically deletes the omitted folders in a temporary copy, strips their bindings from the three registries and assigns test-only versions when the wire schema changes. Keep each feature import on one line (namespace or unaliased named bindings) and each contribution on its own line. If you change the registry syntax, update the runner too. A missing registration or unrecognized contribution should fail, not silently test the original plugin.

The portable boundary check scans literal relative ESM imports, including type imports, re-exports and literal dynamic imports in production TS/TSX. Only the three root composition files may directly import optional modules from outside their own feature. This is a dependency convention check, not a TypeScript compiler or a runtime loader: computed paths and aliases are outside its scope. The same check rejects all detected runtime cycles, excluding type-only edges. There are no exceptions. The composer receives the catalog hook from `web.tsx`; importing the catalog at runtime from Send to Thread would bring back the cycle.

Keep contract methods in `features-contract.ts` and list each grant under `read`, `send` or `configure`. Mirror the method order in `features-worker.ts` and register optional UI contributions in the static slots in `features-web.tsx`. Keep the browser and worker entry points separate.

### Manual investigation

To reproduce a reduced build by hand, make a disposable source copy, delete the feature directory, remove its imports and contributions in the composition files and choose a fresh contract version for each different wire schema. To exercise historical data, run this from the full checkout with trusted local source directories:

```sh
THREADS_INITIAL_SOURCE=/path/to/original-main \
THREADS_REINSTALL_SOURCE=/path/to/core-only \
THREADS_EXPECT_CORE_ONLY=1 npm run test:e2e
```

This creates tasks with the original plugin, then installs the reduced plugin over the same temporary history. It verifies the ordinary button with a draft and reopens the second task without its siblings.

### Context Meter

Remove `features/context-meter/` and its import and contribution lines (`contextMeter.*`, `contextMeter(resolve)` and `ThreadFooter:ThreadMeter`) in the three composition files. Leave the empty registries in place. A build without `meter` needs a distinct wire version. The footer defaults to rendering nothing. E2E modules may export `beforeIndependent` and `afterIndependent` to check the same thread before and after its first message.

### Automatic Titles

Delete `features/automatic-titles/` and its import and contribution lines in the three composition files (including `titleExtension`, `useAfterFirstSend`, `useThreadExtras` and `ThreadSettings` registrations). Keep the optional slots and use a distinct wire version. Manual rename and persisted titles stay in core.

### Model Sync

Delete `features/model-sync/` and its `modelSync` and `syncBeforeSubmit` import and contribution lines in the three composition files. Leave the optional slots and use a distinct wire version. Without synchronization the thread keeps its own model. Core `prepare` reports first-send eligibility from committed child inputs, not the catalog or the optional model hook. Preparation does not reserve a send. Only after a successful submission may the UI request a title; the title worker deduplicates concurrent requests. Model Sync still requires Configure and can reject a submission before it reaches the host.

### Source Preview

Remove `features/source-preview/` plus `sourcePreview` and `SourcePreview` imports and contributions in the three composition files. Leave the slots and use a distinct wire version. Without the preview the native origin remains visible. Navigation and context isolation are still core responsibilities.

### Unread Indicator

Remove `features/unread-indicator/` and the `unreadIndicator` import and contribution in `features-web.tsx`. Keep the status slot. This does not change the wire schema or erase stored marks. The browser probe discovers `tests/*.browser.mjs` in feature folders.

## Before releasing

Install the Git source on a disposable Pi using the Plugins page. Check the main composer and side menu, both languages, branching from human and agent messages, rename, read state, permissions, concurrent replies, source navigation and reopening after restart.

Verify install → use → disable → enable → remove → reinstall on an unmodified host. Check that the original UI and behavior return without manual cleanup, no plugin work continues after teardown, and controls appear only once after reinstall.
