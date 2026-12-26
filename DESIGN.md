# Pi Threads interface guidelines

The main chat stays in place. A follow-up opens beside it on desktop and in the host's session tabs on narrow screens. Opening the list must not start a conversation or a model call.

## Controls

- Use Pi Roam's transcript, composer, menu, settings rows and activity indicator. Use the host's Elanor buttons, input and empty state. Do not bundle a second UI runtime.
- Keep the thread header to one line: back, title, options. Truncate long titles visually, not in storage. Put personal defaults in preferences, not in the header.
- Keep session navigation intact. Use scoped portals for message actions and sidebar rows, with native icons, semantic theme tokens and visible keyboard focus. Do not style the rest of the host.
- A highlighted row indicates the open thread. An end-aligned dot indicates an unread answer. The working indicator means activity, not unread status. Provide accessible text for each state.
- A compact source is a three-line text preview, not a second Markdown view. Use the host parser to extract labels without mounting links, media or HTML. Expand the original native message in place. Display changes must not change the model context.
- Use translated names for icon controls. Return focus to the options button after saving or cancelling a title. Keep unsaved input intact when a save fails.
- Distinguish loading, empty, unavailable and failed states. Never imply that a denied read is an empty conversation.

## Visual review

Use an isolated Pi with fictional messages. Check both themes, English and Brazilian Portuguese, wide and narrow panes, and phone-sized viewports. Inspect long titles, unread rows, empty lists, Markdown excerpts, the title notice and the action menu. Try keyboard-only navigation, change themes with text selected, then cancel and save a rename. Check that removing the plugin leaves no injected controls or hidden messages.

See [Contributing](CONTRIBUTING.md) for test commands and lifecycle rules. The [community design guide](https://rcarmo.github.io/pi-roam-plugins/design/) is a useful reference for host controls; the catalogue's own palette is not the plugin theme.
