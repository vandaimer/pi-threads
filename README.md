# Pi Threads

Follow up on a specific message without interrupting the main conversation. Pi Threads adds a side panel to Pi Roam sessions. Each thread starts with the history up to the selected message. Later replies stay in their own conversation.

## Install

Requires **Pi Roam 1.11.0** with Coding, Sessions, Transcript and Harness enabled. The Pi owner installs the plugin:

1. Open **Settings → This Pi → Plugins**.
2. Choose **Add plugin** and paste this repository's Git URL.
3. Review the source and requirements, install it, and choose **Apply** if prompted.

No separate application, launcher or API key is required. Only install code you trust: a plugin runs with access to your Pi.

## Start a thread

1. Open a session and select **Threads** in the header or the side area's **+** menu.
2. Choose **New thread** and select a message from a person or a final agent answer. Use **Older messages** to browse earlier history.
3. Send a reply in the panel. **Back** returns to the list. Selecting the same source opens the same thread.

Threads appear in the list after the first reply. The first message supplies a provisional title. **Rename** changes it for the session. **View original** jumps to the source message.

The panel shows activity and reply counts, excluding the source and tool calls. The list refreshes periodically. An unread answer is marked read when Pi Roam reports it visible. You can also choose **Mark as read**.

## Language and data

English is the default. Choose **Português (BR)** in the panel to switch languages immediately. The selection and read markers are stored in the browser per person. This does not change Pi Roam's own language or translate messages.

Threads use the existing session and its permissions. They are not private from other session participants. Tool actions can affect the same files as the main conversation. Ordinary provider charges apply to replies. Pi Threads does not make additional model calls to generate titles.

## License

[MIT](LICENSE)
