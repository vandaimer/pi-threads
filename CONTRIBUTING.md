# Contributing

Use a topic branch and describe the behavior change and checks you ran. Never include sign-in links, credentials, personal conversation history or unredacted logs.

- Keep English and Brazilian Portuguese panel labels together in `strings.ts`.
- Follow the plugin lifecycle rules below.
- Keep the package and manifest versions aligned and update the changelog.
- Run `npm run check` for portable checks. CI runs these checks without a Pi.
- For integration tests, set `PI_ROAM_ROOT` to an unmodified Pi Roam 1.11.0 distribution containing `apps/roam`, `packages` and `node_modules`. Run `npm test` with the supported Node runtime. It stages a folder source, evaluates both facets, and uses temporary SQLite databases and a simulated provider. It does not start a server.
- Pi Roam is a peer supplied by the host. The integration suite uses the distribution directly rather than asking npm to resolve a second host installation.

## Architecture: self-contained and reversible

Installation through Pi Roam must be sufficient to enable every feature. Removing the plugin must restore the original host behavior. Reinstalling must work without manual repair.

- Never edit or patch Pi Roam, its built-in plugins, or their files. No custom build, external launcher, machine-specific paths, or manual setup.
- Prefer public extension points. A plugin-owned adapter may use the DOM or an internal interface available to the plugin if necessary. Keep it isolated, check compatibility and permissions, and disable only the affected feature when unavailable. Never bypass the host loader or read private files from the installation.
- Scope UI changes to the plugin lifecycle. Remove injected elements, styles, listeners, observers, timers and pending work on teardown. Restore any affected native UI and avoid duplicate controls on remount.
- Removing behavior is separate from deleting user content. Never delete conversations as a side effect of unloading the plugin. Document any retained settings and data.

## Before releasing

Install the Git source on a disposable Pi using the Plugins page. Check the header and side menu, both languages, branching from human and agent messages, rename, read state, permissions, concurrent replies, source navigation and reopening after restart.

Verify install → use → disable → enable → remove → reinstall on an unmodified host. Check that the original UI and behavior return without manual cleanup, no plugin work continues after teardown, and controls appear only once after reinstall.
