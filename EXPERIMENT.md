# Native integration probe — Pi Roam 1.11.0

This branch is for evaluation, not a release. No changes to the host are needed.

## DOM

The header provides a session-scoped opener. Its React portals target only committed rows in the main transcript, by session, conversation and the entry scroll anchor. The answer render key is **not** an entry ID. The server still validates the parent and origin. The rail section mounts a scoped observer, not a replacement for Pi Roam's row or menu. Removing either component disconnects its observer and removes owned slots.

Run `node browser-probe.mjs` with PI_ROAM_ROOT, Playwright and Chromium (optional PLAYWRIGHT_ENTRY and CHROMIUM overrides). This uses the real inline components on synthetic host DOM, mocked holds, a simulated native link and no live Pi. It is not an end-to-end install test. Recheck selectors on each host release. Inactive sessions rely on the current page's catalog cache; cold discovery, permission revocation, different layouts and real cross-session routing need verification. No inline controls if the header isn't mounted. The side panel remains the fallback.

Related approaches: [Speedometer](https://github.com/prinpal/pi-roam-speedometer) replaces AnswerFoot; [Pi Roam Threads](https://github.com/dbachelder/pi-roam-threads) replaces RailView; [Automation](https://github.com/badlogic/pi-roam-automation) contributes a rail section. The built-in Chrome plugin uses portals; Layout uses scoped DOM observation. This probe avoids competing for exclusive replacements.

## Models

Run `node model-probe.mjs` and `npm test` with PI_ROAM_ROOT set. The former uses the real session store implementation with simulated records (not a running server); the latter uses Durable and SQLite with a simulated provider. No live model requests.

The session setter rejects an unreported, unnamed non-main fork. Do not register a fake subagent or change the main conversation. The worker API's configure function can copy an applied choice to a plugin-owned idle fork. The probe tests the operation, not a new exposed worker method. No automatic synchronization is enabled in the UI.

Next experiment: an explicitly authorized worker operation (Configure, derive the current main and model server-side, check ownership and idle state) awaited by the public Composer.send before AgentConversation.submit. Validate permissions, racing sends and a model switch still propagating from the session. A busy thread must keep its current model until idle. Never resubmit a message to retry synchronization.
