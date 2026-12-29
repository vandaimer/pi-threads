# <img src="docs/brand/mark.svg" width="32" height="32" alt=""> Pi Threads

**Ask Pi a side question without losing your place in the main conversation.**

Pi Threads is an independent plugin for [Pi Roam](https://pi.dev/roam). Start a separate conversation or branch from your message or an answer from [Pi](https://pi.dev/). Keep the same coding agent and explore the topic in a side panel.

[Install](#install) · [Try it](#try-it) · [How context works](#how-context-works) · [Settings](#settings) · [Compatibility](#compatibility)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png">
  <img src="docs/screenshots/overview-light.png" alt="Pi Roam with two threads in the sidebar, a search API rollout plan in the main chat, and a conversation about rollback thresholds on the right." width="100%">
</picture>

*The rollout plan stays in the middle. On the right, Pi answers questions about rolling back. The sidebar highlights the open thread. A blue dot marks an unread reply in another thread.*

## Install

In Pi Roam, open **Settings → This Pi → Plugins → Add plugin** as the Pi owner. Paste this source:

```text
git:github.com/vandaimer/pi-threads
```

Review the source, choose **Install**, then **Apply** if prompted. Pi Threads uses your existing session and model. No separate API key or launcher is needed.

<details>
<summary>Prefer the Pi Roam CLI?</summary>

```sh
pi-roam plugin install git:github.com/vandaimer/pi-threads
```

This installs the Pi Roam plugin, not an extension for the standalone Pi terminal agent.

</details>

> **Model usage:** Automatic AI titles are on by default for people with Configure access. This can add one model request per new thread. Choose **Disable** on the first thread before sending, or turn off **Automatic AI titles** in [settings](#settings).

## Try it

**Send to thread:** Write plain text in the main composer and click **In thread** (the **Threads** button changes as you type) instead of pressing Enter. The task appears in the main transcript as a Pi Threads entry, but only the new thread receives the request. Open the link under the task to follow up. Enter still sends normally. No attachments, chips or template expansion in this action (32,000 characters maximum).

If sending fails, retry the same text in the same tab, even after reloading. The tab keeps a pending request ID keyed by a digest until acknowledged. This requires a secure browser context and session storage. Check the thread before retrying from another tab. The task card needs Pi Threads to render; removing the plugin does not erase the thread.

### 1. Start a topic or pick a message

For a new topic, leave the main composer empty and choose **Threads → New thread**. Type directly in the side panel. Nothing is posted to the main chat. Each new thread is separate and appears in the list after its first message.

For a follow-up, ask Pi: **“Plan the search API rollout.”** Under the answer, choose **Reply in thread**. You can also branch from your own question.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/start-dark.png">
  <img src="docs/screenshots/start-light.png" alt="Reply in thread appears under both the user's question and Pi's rollout plan." width="700">
</picture>

### 2. Explore a side question

In the side panel, ask **“When should we roll back?”** Then ask **“What sample size do we need?”** Both replies stay in the thread. In the main chat, the original answer now has a reply count.

Try a second branch from your original question: **“What should the dashboard show?”** You now have two discussions in the same session, each with its own history.

### 3. Find your way back

<table>
<tr>
<td width="50%" valign="top">
<strong>Reopen a thread</strong><br><br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/list-dark.png">
  <img src="docs/screenshots/list-light.png" alt="The thread list shows four replies for Rollback thresholds and two replies with an unread indicator for Launch dashboard.">
</picture>
<br><br>
Click the reply count, expand <strong>Threads</strong> under the session in the sidebar, or use the back arrow to see the list. Selecting the same message reopens its thread.
</td>
<td width="50%" valign="top">
<strong>Return to the source</strong><br><br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/menu-dark.png">
  <img src="docs/screenshots/menu-light.png" alt="The thread menu offers View original and Rename above a collapsed source message.">
</picture>
<br><br>
Choose <strong>••• → View original</strong> to jump to the message in the main chat. Use <strong>Show more</strong> to expand it in place, or <strong>Rename</strong> to give the thread a new title.
</td>
</tr>
</table>

The reply count includes your follow-ups and Pi's answers, not the source or tool calls. An answer is marked read when Pi Roam reports it visible. You can also choose **••• → Mark as read**.

*Screenshots show Pi Threads 0.9.5 running in Pi Roam 1.12.0 with a simulated model and fictional messages. [Light preview](docs/screenshots/overview-light.png) · [Dark preview](docs/screenshots/overview-dark.png)*

## How context works

Click **Context** below the thread composer to see the estimated tokens in use, remaining model window (when known), and a breakdown of the active context. The starting label distinguishes independent threads from replies to a single message. History lookups count as tool results, not as the original message. The total uses the latest applicable model usage plus estimates for subsequent messages; category estimates can differ from that total. The meter is read-only and leaves compaction to Pi Roam.

![A side thread branches from the selected message. Later main chat messages stay on the original path.](docs/brand/context.svg)

| What you do | What Pi sees |
| --- | --- |
| New thread | Your first message and the usual session instructions and tools. Main chat history up to creation is available on demand, not sent by default. |
| Reply in thread | The selected message, your follow-up, and the session's usual instructions and tools. |
| Keep chatting there | The thread's own turns. Later changes in the main chat and replies in sibling threads are not added. |
| Expand the source | No change to model context. This only changes the display. |
| Ask about an earlier decision | Pi can read relevant messages from before the branch point, if the session allows it. |

Need more context? Ask Pi: **“Check the main chat. Why did we start with 5% of traffic?”** Pi can look up earlier messages on request or when essential information is missing.

<details>
<summary>History access and usage</summary>

Pi uses Pi Roam's history reader through Code Mode. If those tools are unavailable, Pi is instructed to ask for the missing detail rather than guess. Retrieved material can remain in the thread and count toward usage.

</details>

**Subagent replies.** A thread waits for each new subagent to return its result instead of posting a background report to main. Even with `wait: false`, spawning returns the result, not a reusable handle. Start a fresh subagent for follow-ups. Threads and their subagents cannot use the subagent `send` tool. The session registry is still shared: main can explicitly look up an answer or reopen a named agent.

**Threads share session permissions.** They are visible to other session participants. Tools can affect the same files as the main chat. A separate conversation is not a private sandbox.

<details>
<summary>What happens to threads created before 0.9.4?</summary>

The next send while the thread is idle applies the new context boundary without dropping existing replies. Running or queued work is left alone. Later compactions and handoffs are not rewound. Existing summaries and replies may still contain earlier details.

</details>

## Settings

Open your account and select **Your preferences → Pi Threads**. Owners can also use **Settings → This Pi → Pi Threads**. Both paths change the same personal preferences in this browser.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/settings-dark.png">
  <img src="docs/screenshots/settings-light.png" alt="Pi Threads settings with a language picker and an Automatic AI titles switch." width="448">
</picture>

- **Language:** English by default. Choose **Português (BR)** for Brazilian Portuguese. This changes the plugin interface, not Pi Roam or your messages.
- **Automatic AI titles:** The first follow-up supplies a provisional name. When enabled, the session model gets up to 240 characters each from the source and first follow-up to suggest a title in the follow-up's language. Independent threads use only the first message. No tools or chat messages are added.
- **Manual titles:** If automatic naming is off or failed, choose **••• → Generate AI title** and confirm the extra request. Failures are not retried automatically. Use **Rename** to override a title. Manual names are never replaced automatically.

### Model selection

Choose the provider, model and thinking level in the main conversation. With Configure permission, sending to an idle thread syncs it to the main conversation's applied choice. A change still propagating from the picker may take another send. Active runs, compactions and queued work keep their current settings. Without Configure, sending uses the thread's current model.

## Compatibility

- **Pi Roam:** 1.11.0 or 1.12.0, with Coding, Sessions, Transcript, Mentions, Harness, Providers and Preferences enabled. The 0.9.5 walkthrough was tested on 1.12.0.
- **If inline controls are missing:** Open **Threads** from the main composer or the side area's **+** menu, select **From message**, then choose the source. Inline controls depend on Pi Roam's message and session markup. Inactive sessions are discovered when opened.
- **Removal:** Disable or remove Pi Threads in the plugin manager. Its controls disappear without modifying Pi Roam files. Conversation history and browser preferences, including read markers and session hints, are preserved.

[Contributing and tests](CONTRIBUTING.md) · [Design guidelines](DESIGN.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)
