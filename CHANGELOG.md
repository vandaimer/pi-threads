# Changelog

## Unreleased

- Share title and source text limits across validation and display, and reuse surrogate-safe truncation for generated titles.

- Standardize source and test formatting with pinned Prettier and check it in CI.

- Separate panel navigation, thread list rendering and message selection. Exercise keyboard navigation and source refresh in wide and narrow layouts.

- Group feature registrations by permission and remove the catalog import cycle. Reject runtime cycles without exceptions.

- Determine first sends in core, independently of Model Sync. Ignore metadata before the first user input and find that input across pages for title generation. Update the remote contract to v11 without changing stored history.

- Run strict types, integration, browser, E2E and removal tests against Pi Roam 1.11.0 and 1.12.0 in CI. Reject new runtime import cycles in portable checks.

- Check feature boundaries and automate full, single-feature removal, core-only and history compatibility tests.

- Show unread indicators only for final assistant answers. Sending a follow-up or stopping a turn without an answer leaves the previous read state intact.

- Move read marks, badges, labels and the mark-read menu into an optional browser feature.

- Isolate compact source previews and the permission to read excerpts.

- Isolate idle model synchronization and its pre-submit hook.

- Move title generation, notice, preferences and confirmation UI into an optional feature.

- Isolate Context Meter behind optional read, worker and thread footer registrations.

- Isolate Send to Thread registration and discover its tests locally. Keep existing task cards readable without the send action.

## [0.12.1]

- Fix Stop in the thread composer so you can interrupt a running turn and send a correction without stopping the main chat.

## [0.12.0]

- Send plain text straight from the main composer to a background thread without starting a main turn.
- Replace three composer controls with one contextual Threads / In thread button. Independent threads remain available from the panel.

## [0.11.0]

- Show a read-only thread context meter with initial origin, active estimates and model window. Compaction stays native.

## [0.10.0]

- Start independent threads from the main composer or the thread list without posting in the main chat.
- Keep message-based replies and the source picker under **From message**. Independent threads start with empty model context and retain on-demand access to the main history up to creation.

## [0.9.5]

- Use native Elanor controls and Pi Roam activity, loading and error indicators.
- Highlight the open thread, keep unread dots visible and expose full titles on hover.
- Show clean, three-line Markdown text previews in the thread and source picker.
- Restore keyboard focus after renaming or cancelling and test theme changes during editing.

## [0.9.4]

- Start a thread at its selected message in both the panel and the model context.
- Guide the agent to read relevant earlier messages on demand through existing Pi Roam tools.
- Keep thread replies and main history intact when updating older threads on an idle send.

## [0.9.3]

- Add Pi Threads under This Pi for owners and Your preferences for each person.
- Share the existing browser-local language and automatic title settings between both views.
- Remove the settings button and popover from the thread panel.

## [0.9.2]

- Put thread navigation, title and actions on a single line. Move View original and Mark as read into the thread menu.
- Keep language and AI preferences in a dedicated settings popover. Preserve language selection without Configure access.
- Simplify the thread list and inline title editor.

## [0.9.1]

- Use the native floating thread menu, with keyboard navigation and outside dismissal.
- Offer manual generation only for provisional titles when automatic naming is off or failed. Prevent regeneration of existing titles.
- Accept Pi Roam 1.12.0 alongside 1.11.0.

## [0.9.0]

- Collapse long thread origins to three lines. Toggle the native message with Show more / Show less.
- Keep short origins, the main transcript and model history unchanged.

## [0.8.0]

- Enable automatic AI titles for new threads by default with a one-time notice and an immediate opt-out.
- Add a browser-local setting and an explicit title request under thread options.
- Preserve manual names, skip automatic retries and keep title generation out of conversation history.

## [0.7.0]

- Reply directly to a human message or final answer. Reopen threads from inline counts.
- Expand threads under their session in the coding sidebar, including after a page reload.
- Synchronize an idle thread's model, provider and thinking before sending with Configure access.
- Use a compact thread composer and keep the panel's original message picker as a fallback.
- Exercise the complete installation lifecycle with a disposable Pi and a simulated provider.

## [0.6.0]

- Open Threads from the session header or side panel menu.
- Choose a message, reply in a branch and return to the original.
- Browse reply counts, activity and unread status. Rename a thread in its panel.
- Switch between English and Brazilian Portuguese in the panel.
