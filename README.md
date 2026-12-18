<p align="center">
  <img src="public/favicon.svg" width="88" height="88" alt="Parley logo">
</p>

<h1 align="center">Parley</h1>

<p align="center">Read your chat exports like a messenger.</p>

<p align="center"><a href="https://jsonl-reader-gamma.vercel.app/"><strong>Open Parley →</strong></a></p>

![Parley showing a conversation in a macOS-style window](public/og.png)

Drop one or more `.jsonl` chat exports and Parley turns them into threads you can scroll, search, edit and export. Everything runs in your browser: files are read on your device, saved to IndexedDB, and never uploaded.

## Features

- **Merge by date and time.** Add files at any point. Messages are deduplicated on contact, exact instant and text, then sorted by timestamp. Messages that share a timestamp keep their order from the file.
- **Replace** starts over with new files, after you confirm.
- **Fast with big archives.** Files are streamed line by line and the thread is virtualized, so 100k messages stay smooth.
- **Search** across every message and contact, with results grouped by conversation. Click a result to jump to the message in context.
- **Filter** by date range and contact.
- **Edit in place.** Double-click a message to change it. Edits are saved separately, marked with a dot, and can be reverted.
- **Drafts** per contact. The composer only saves; it never sends.
- **Export** the current view or the whole archive as `.jsonl`, with edits applied.
- **Refresh** reloads what's saved, and **Delete all data** clears it after you confirm.
- **Keyboard:** <kbd>↑</kbd>/<kbd>↓</kbd> switch conversations, <kbd>⌘F</kbd> focuses search, <kbd>Esc</kbd> clears it.
- Dark and light appearance. Your choice and selected contact are remembered.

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
