# Pi Threads

Follow up on a specific message without interrupting the main conversation. Pi Threads adds a side panel to Pi Roam sessions. Each thread starts with the selected message, not the entire earlier conversation. Later replies stay in their own conversation.

## Install

Requires **Pi Roam 1.11.0 or 1.12.0** with Coding, Sessions, Transcript, Mentions, Harness and Preferences enabled. The Pi owner installs the plugin:

1. Open **Settings → This Pi → Plugins**.
2. Choose **Add plugin** and paste this repository's Git URL.
3. Review the source and requirements, install it, and choose **Apply** if prompted.

No separate application, launcher or API key is required. Only install code you trust: a plugin runs with access to your Pi.

## Start a thread

1. Choose **Reply in thread** below a human message or a final agent answer in the main conversation.
2. Send your follow-up in the side panel. The original conversation remains available.
3. Reopen the branch from the reply count or expand **Threads** under its session in the sidebar. Selecting the same source opens the same thread.

Alternatively, open **Threads** from the main composer or the side area's **+** menu, select **New thread**, and choose the source. This path also works if a layout lacks inline controls.

Threads appear in the list after the first reply. The first message supplies a provisional title. **••• → Rename** changes it for the session. Long source messages in a thread start as a three-line preview. **Show more** reveals the native message, and **Show less** restores the preview. **••• → View original** jumps to the source message. The back arrow returns to the thread list.

The panel shows activity and reply counts, excluding the source and tool calls. The list refreshes periodically. An unread answer is marked read when Pi Roam reports it visible. You can also choose **••• → Mark as read**.

## Context on demand

The side panel starts at the selected message. The model receives that message and the thread's own turns, along with normal session instructions and tools. Expanding a long source only changes the display. The main conversation is not modified.

Earlier messages are still stored. Ask, for example, “Check the main conversation for the reason we chose this approach.” The agent is instructed to consult relevant earlier messages when asked or when essential information is missing. This uses Pi Roam's existing history reader through Code Mode, subject to its availability and permissions. If unavailable, the agent is asked to request the missing detail. Retrieval is a model decision, not an automatic import. Retrieved material can remain in the thread and count toward usage.

A thread can look back through its original branch point, not into later main messages or sibling threads. This is a context boundary, not a privacy boundary. For older threads, the next idle send applies the boundary without dropping thread replies. Running or queued work is left alone. Existing compactions and handoffs that already start later are not rewound, and prior summaries or replies can still contain earlier details.

## Model selection

Choose the provider, model and thinking level in the main conversation. For people with Configure permission, a send to an idle thread first synchronizes it to the main conversation's applied choice. Changes still propagating from the model picker may take another send. Active runs, compactions and queued work keep their current settings. Without Configure, sending uses the thread's current model.

## Pi Threads settings

Open your account and select **Your preferences → Pi Threads**. Pi owners can also open **Settings → This Pi → Pi Threads**. Both routes edit the same personal settings in this browser, not defaults for other people. You can use them before starting a conversation.

Choose **Language → Português (BR)** to switch from English immediately. This does not change Pi Roam's own language or translate messages. The language, automatic title preference, read markers and hints about which sessions have threads are stored in the browser per person.

Threads use the existing session and its permissions. They are not private from other session participants. Tool actions can affect the same files as the main conversation. Ordinary provider charges apply to replies.

### AI titles

**Automatic titles are on by default for people with Configure access. This can incur additional charges.** Choose **Disable** on the first new thread before sending, or turn off **Automatic AI titles** in Pi Threads settings. The notice and preference are per person in this browser.

The first send in a new thread can trigger one extra request to the session model. It includes up to 240 characters each from the source and first human reply, not the full history. The model is asked for a short title in the language of that reply. The request uses no tools and adds no chat messages. Failures leave the provisional title in place without automatic retries.

For a provisional title, **••• → Generate AI title** is available only when automatic naming is off or an attempt failed. Confirm to make a separate request. Once named by AI or by hand, use **Rename** to change the title.

## Compatibility

The plugin adds controls to existing message and session rows without modifying Pi Roam files. The row attributes are version-specific. Inactive sessions are discovered when opened; expanding a remembered group refreshes its titles. Removing the plugin removes its controls, not your conversation history or browser preferences.

## License

[MIT](LICENSE)
