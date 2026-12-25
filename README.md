# Pi Threads

Follow up on a specific message without interrupting the main conversation. Pi Threads adds a side panel to Pi Roam sessions. Each thread starts with the history up to the selected message. Later replies stay in their own conversation.

## Install

Requires **Pi Roam 1.11.0** with Coding, Sessions, Transcript, Mentions and Harness enabled. The Pi owner installs the plugin:

1. Open **Settings → This Pi → Plugins**.
2. Choose **Add plugin** and paste this repository's Git URL.
3. Review the source and requirements, install it, and choose **Apply** if prompted.

No separate application, launcher or API key is required. Only install code you trust: a plugin runs with access to your Pi.

## Start a thread

1. Choose **Reply in thread** below a human message or a final agent answer in the main conversation.
2. Send your follow-up in the side panel. The original conversation remains available.
3. Reopen the branch from the reply count or expand **Threads** under its session in the sidebar. Selecting the same source opens the same thread.

Alternatively, open **Threads** from the main composer or the side area's **+** menu, select **New thread**, and choose the source. This path also works if a layout lacks inline controls.

Threads appear in the list after the first reply. The first message supplies a provisional title. **Rename** changes it for the session. **View original** jumps to the source message.

The panel shows activity and reply counts, excluding the source and tool calls. The list refreshes periodically. An unread answer is marked read when Pi Roam reports it visible. You can also choose **Mark as read**.

## Model selection

Choose the provider, model and thinking level in the main conversation. For people with Configure permission, a send to an idle thread first synchronizes it to the main conversation's applied choice. Changes still propagating from the model picker may take another send. Active runs, compactions and queued work keep their current settings. Without Configure, sending uses the thread's current model.

## Language and data

English is the default. Choose **Português (BR)** in the panel to switch languages immediately. The selection, read markers and hints about which sessions have threads are stored in the browser per person. This does not change Pi Roam's own language or translate messages.

Threads use the existing session and its permissions. They are not private from other session participants. Tool actions can affect the same files as the main conversation. Ordinary provider charges apply to replies. Pi Threads does not make additional model calls to generate titles.

## Compatibility

The plugin adds controls to existing message and session rows without modifying Pi Roam files. The row attributes are version-specific. Inactive sessions are discovered when opened; expanding a remembered group refreshes its titles. Removing the plugin removes its controls, not your conversation history or browser preferences.

## License

[MIT](LICENSE)
