# Contributing

Use a topic branch and describe the behavior change and checks you ran. Never include sign-in links, credentials, personal conversation history or unredacted logs.

- Keep English and Brazilian Portuguese panel labels together in `strings.ts`.
- Use the public Pi Roam contracts. Do not patch the host.
- Keep the package and manifest versions aligned and update the changelog.
- Run `npm run check` for portable checks. CI runs these checks without a Pi.
- For integration tests, set `PI_ROAM_ROOT` to an unmodified Pi Roam 1.11.0 distribution containing `apps/roam`, `packages` and `node_modules`. Run `npm test` with the supported Node runtime. It stages a folder source, evaluates both facets, and uses temporary SQLite databases and a simulated provider. It does not start a server.
- Pi Roam is a peer supplied by the host. The integration suite uses the distribution directly rather than asking npm to resolve a second host installation.

## Before releasing

Install the Git source on a disposable Pi using the Plugins page. Check the header and side menu, both languages, branching from human and agent messages, rename, read state, permissions, concurrent replies, source navigation and reopening after restart.
