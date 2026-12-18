<p align="center">
  <img src="public/favicon.svg" width="88" height="88" alt="Parley logo">
</p>

<h1 align="center">Parley</h1>

<p align="center">Read your chat exports like a messenger.</p>

<p align="center"><a href="https://jsonl-reader-gamma.vercel.app/"><strong>Open Parley →</strong></a></p>

<p align="center">
  <img src="docs/screenshots/launch.gif" width="760" alt="Parley's launch animation: the logo draws itself, then the window opens">
</p>

Drop one or more `.jsonl` chat exports and Parley turns them into threads you can scroll, search, edit and export. Everything runs in your browser: files are read on your device, saved to IndexedDB, and never uploaded.

![A 4,087-message conversation in the dark appearance](docs/screenshots/dark.png)

## Light and dark

The window follows the macOS look: a translucent sidebar, Messages-style bubbles with tails, and day separators with a label that sticks to the top as you scroll. Switch appearance from the toolbar; Parley remembers your choice and the conversation you had open.

![The same conversation in the light appearance](docs/screenshots/light.png)

## Search everything

Search runs across every message and contact at once. Results are grouped by conversation with the match highlighted. Click one to jump to the message in its thread. <kbd>⌘F</kbd> focuses the field and <kbd>Esc</kbd> clears it.

![Search results for "lisbon" grouped by conversation](docs/screenshots/search.png)

## Filter by date and contact

Narrow the sidebar by contact name and the thread by a date range. Both clear with one click, and **Export this view** saves only what's on screen.

![Contacts filtered by name and a thread limited to June–August 2025](docs/screenshots/filters.png)

## Import at any size

Files stream in line by line with a running count, and the thread is virtualized, so an archive of 100,000 messages stays smooth.

![Importing a large export with a live line counter](docs/screenshots/import.png)

## Merge by date and time

Add more files whenever you like. Each message is matched on contact, exact instant and text, so a backup that overlaps what you already have only adds what's new. Everything is then ordered by timestamp, and messages that share a timestamp keep their order from the file.

<p align="center">
  <img src="docs/screenshots/merge.png" width="620" alt="Import summary: 12 new messages, 4 duplicates already here">
</p>

## Edit in place

Double-click any message to change it. Edits are stored separately from your import, marked with a dot, and can be reverted. Exports include them.

![Editing a message; an earlier edit shows its dot](docs/screenshots/edit.png)

## Archive actions

The **More** menu holds everything else: add files, replace the archive with new files, export the current view or everything, refresh from storage, and delete all data. Anything that removes data asks first.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/menu.png" alt="The More actions menu"></td>
    <td width="50%"><img src="docs/screenshots/confirm.png" alt="Confirmation before deleting all data"></td>
  </tr>
</table>

## First run and small screens

With nothing loaded, the whole pane is a drop zone, and **try an example** loads a short made-up archive ([`public/examples/example-chats.jsonl`](public/examples/example-chats.jsonl)) so you can look around first. On a phone the sidebar stacks above the thread.

<table>
  <tr>
    <td width="66%"><img src="docs/screenshots/empty.png" alt="Empty state with a drop zone"></td>
    <td width="34%"><img src="docs/screenshots/mobile.png" alt="Parley on a phone-sized screen"></td>
  </tr>
</table>

## All features

- **Merge by date and time**, with duplicates skipped and same-second order kept.
- **Replace** the archive with new files, after you confirm.
- **Fast with big archives:** streamed import, virtualized thread, 100k messages.
- **Search** across everything, grouped by conversation, with jump-to-message.
- **Filter** by date range and contact.
- **Edit in place**, marked and revertible.
- **Example archive** one click away on the empty screen.
- **Drafts** per contact. The composer only saves; it never sends.
- **Export** the current view or the whole archive as `.jsonl`, with edits applied.
- **Refresh** reloads what's saved, and **Delete all data** clears it after you confirm.
- **Keyboard:** <kbd>↑</kbd>/<kbd>↓</kbd> switch conversations, <kbd>⌘F</kbd> focuses search, <kbd>Esc</kbd> clears it.
- Links are clickable and line breaks are kept.
- Dark and light appearance. Your choice and selected contact are remembered.

Screenshots use generated demo data.

## File format

One JSON object per line:

```jsonl
{"name":"Ana Ruiz","mine":false,"at":"2024-03-01T10:00:00Z","text":"Did the export finish?"}
{"name":"Ana Ruiz","mine":true,"at":"2024-03-01T10:01:30+01:00","text":"Yep, loading it now"}
```

| Field  | Type    | Notes |
| ------ | ------- | ----- |
| `name` | string  | The contact; each name becomes one conversation. |
| `mine` | boolean | `true` for messages you sent. Optional, defaults to `false`. |
| `at`   | string  | ISO 8601. Without an offset it's read as local time, as is `YYYY-MM-DD HH:MM`. |
| `text` | string  | Line breaks are kept and links become clickable. |

Invalid lines are skipped and counted in the import summary.

## Development

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (node --test)
npm run typecheck
npm run lint
npm run build
```

Built with Vite, React and TypeScript. The only runtime dependency is [react-window](https://github.com/bvaughn/react-window). The display font is [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), self-hosted under the SIL Open Font License (`public/fonts/OFL.txt`).
