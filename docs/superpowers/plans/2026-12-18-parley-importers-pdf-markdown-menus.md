# Parley: Real Imports, PDF Evidence Export, Markdown Reader, macOS Menus & Settings — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Parley opens the chat files people actually have (WhatsApp `.txt` including groups, Claude Code sessions, ChatGPT `conversations.json`), exports any range of a conversation to a redacted PDF, reads `.md` documents properly, and gains a macOS menu bar, context menus, a Settings window and real macOS controls, while the existing `.jsonl` messenger stays the main, unchanged experience.

**Architecture:** Each source format gets one pure parser in `src/lib/import/` that turns a file into the existing `Msg` shape (with four new optional fields), so storage, merge, search and the virtualized thread are reused as they are. A small detector picks the parser from file name and first 64 KB. Settings live in one persisted Zustand store. Menus are popover-API components fed by plain item arrays, so the menu bar, the toolbar's More menu, context menus and keyboard shortcuts share one source of truth. PDF export renders a print-only portal and calls `window.print()`; markdown is rendered from `marked`'s token stream into React elements (no HTML strings) in a lazy-loaded chunk.

**Tech Stack:** Vite 8, React 19.3, TypeScript 7 (strict), react-window 2, IndexedDB, `node --test` for unit tests, oxlint. New: `zustand@5`, `marked@18`.

**Spec:** The requirements come from the conversation on 2026-12-18 and are restated under Requirements below; there is no separate spec file.

## Requirements

1. WhatsApp `.txt` import: Android and iOS layouts, 12/24-hour clocks, day-first or month-first dates, multi-line messages, system lines, **group chats** with a sender per message, and "which one is you".
2. Claude Code session import (`~/.claude/projects/**/*.jsonl`): prompts, replies, tool calls, thinking, with a readable title; whole-folder import.
3. ChatGPT `conversations.json` import: the visible branch of each conversation, titles, thinking and tool rows.
4. Select a range of messages and export it as a PDF, with optional redaction of emails, phone numbers, long numbers and names, and a clear note of what was hidden or edited.
5. Proper markdown reading: open `.md` files in a Documents section, and render markdown in AI-chat bubbles.
6. Better buttons (macOS push buttons, segmented controls, switches), a macOS-style menu bar, context menus, and a Settings window.
7. Apple-only look: Messages (iMessage) bubbles and macOS chrome, the system font (SF Pro) across the UI; Bricolage Grotesque stays only on the brand wordmark and preloader.
8. The current `.jsonl` messenger is the main use case: it stays the default section, its file format stays backward compatible, and existing saved message ids (and so edits) don't change.

## Global Constraints

- TypeScript strict. No `any`: use `unknown` and narrowing. Named exports only (no default exports except React pages/routes).
- Comments explain *why*, never *what*. No empty `catch`; rethrow anything you don't handle.
- New dependencies, and only these: `zustand@5` (measured 1.5 kB gzipped for `create` + `persist`; alternative: a 30-line `useSyncExternalStore` store) and `marked@18` (measured 19 kB gzipped; loaded lazily so the main bundle doesn't grow; alternative: a hand-written markdown subset, 0 kB but wrong on nested lists and tables).
- Everything stays local: no network requests, and markdown never loads remote images.
- Files under `src/lib/` import each other with explicit `.ts` extensions, because `node --test` runs them directly.
- Client state that's a user preference goes in the Zustand settings store. Don't migrate the existing `useState` app state.
- Colocate each component with its `.module.css` in its own folder.
- **Do not commit.** The user's global CLAUDE.md says "Never commit unless I ask." Each task ends with a verification checkpoint instead of a commit. Work on a branch: `git switch -c feat/importers-pdf-markdown` before Task 1.
- Commands: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run dev` (http://localhost:5173).
- Manual checks are done in Chrome and Safari on macOS.

## File Map

Create:
- `src/lib/prefs.ts` (+ `prefs.test.ts`): settings types, defaults, `sanitize`.
- `src/lib/settings.ts`: the Zustand store, `useTheme`, `TEXT_SCALE`.
- `src/lib/menu.ts`: `MenuItem`, `SEPARATOR`, `placeMenu`, `openMenu`, `getAnchor`.
- `src/lib/shortcut.ts` (+ test): `matches`.
- `src/lib/convo.ts` (+ test): `isAi`, `convoTitle`, `authorOf`.
- `src/lib/docs.ts` (+ test): `Doc`, `toDoc`, `docTitle`, `wordCount`.
- `src/lib/markdown.ts` (+ test): `safeHref`, `slug`, `plain`.
- `src/lib/redact.ts` (+ test): `aliases`, `nameMatcher`, `redactor`.
- `src/lib/import/util.ts`: `isRecord`, `oneLine`, `basename`.
- `src/lib/import/whatsapp.ts` (+ test), `claudeCode.ts` (+ test), `chatgpt.ts` (+ test), `detect.ts` (+ test), `read.ts`.
- Components (each folder has `X.tsx` and `X.module.css`): `Controls`, `Dialog` (CSS shared by every sheet), `Menu`, `MenuBar`, `FilePicker` (no CSS), `Settings`, `WhatsAppSheet` (no CSS), `FormatsHelp`, `Markdown` (+ `LazyMarkdown.tsx`), `DocsList`, `DocView`, `SelectionBar`, `ExportSheet`, `PrintView` (+ `PrintDoc.tsx`).

Modify: `src/lib/types.ts`, `parse.ts` (+ test), `rows.ts` (+ test), `search.ts` (+ test), `db.ts`; `src/App.tsx`, `App.module.css`, `index.css`, `index.html`; `Thread`, `Toolbar`, `Sidebar`, `SearchResults`, `DropZone`, `ConfirmDialog`; `README.md`; `package.json`.

---

### Task 1: Settings store and Apple-only appearance

**Files:**
- Create: `src/lib/prefs.ts`, `src/lib/prefs.test.ts`, `src/lib/settings.ts`
- Modify: `package.json` (dependency), `src/App.tsx`, `index.html`, `src/index.css`, `src/components/Thread/Thread.module.css`, and the seven CSS rules listed in Step 7

**Interfaces:**
- Produces: `Settings`, `Appearance`, `TextSize`, `DateOrder`, `Section`, `RedactOptions`, `DEFAULTS`, `sanitize(raw: unknown, base: Settings): Settings` (prefs.ts); `useSettings` (Zustand hook with all of `Settings` plus `update(patch: Partial<Settings>): void`), `useTheme(): 'light' | 'dark'`, `TEXT_SCALE` (settings.ts).

- [ ] **Step 1: Install zustand**

Run: `npm install zustand@5`
Expected: `package.json` dependencies gain `"zustand": "^5.x"`.

- [ ] **Step 2: Write the failing test** at `src/lib/prefs.test.ts`

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULTS, sanitize } from './prefs.ts'

test('sanitize keeps well-typed values and drops the rest', () => {
  const s = sanitize(
    { appearance: 'light', textSize: 'huge', showTools: 'yes', myNames: ['Me', 3, ''], redact: { emails: false, phones: 1 }, section: 'ai' },
    DEFAULTS,
  )
  assert.equal(s.appearance, 'light')
  assert.equal(s.textSize, DEFAULTS.textSize)
  assert.equal(s.showTools, DEFAULTS.showTools)
  assert.deepEqual(s.myNames, ['Me'])
  assert.equal(s.redact.emails, false)
  assert.equal(s.redact.phones, DEFAULTS.redact.phones)
  assert.equal(s.section, 'ai')
})

test('sanitize survives values that are not objects', () => {
  assert.deepEqual(sanitize(null, DEFAULTS), DEFAULTS)
  assert.deepEqual(sanitize('x', DEFAULTS), DEFAULTS)
  assert.deepEqual(sanitize({ redact: 'x' }, DEFAULTS).redact, DEFAULTS.redact)
})
```

- [ ] **Step 3: Run it to see it fail**

Run: `node --test src/lib/prefs.test.ts`
Expected: FAIL, `Cannot find module './prefs.ts'`.

- [ ] **Step 4: Implement** `src/lib/prefs.ts`

```ts
export type Appearance = 'system' | 'light' | 'dark'
export type TextSize = 'small' | 'medium' | 'large'
export type DateOrder = 'auto' | 'dmy' | 'mdy'
export type Section = 'messages' | 'ai' | 'docs'
export type RedactOptions = { emails: boolean; phones: boolean; numbers: boolean; names: boolean; edits: boolean }

export type Settings = {
  appearance: Appearance
  textSize: TextSize
  renderMarkdown: boolean
  showTools: boolean
  showThinking: boolean
  myNames: string[]
  dateOrder: DateOrder
  section: Section
  redact: RedactOptions
}

export const DEFAULTS: Settings = {
  appearance: 'system',
  textSize: 'medium',
  renderMarkdown: true,
  showTools: true,
  showThinking: false,
  myNames: [],
  dateOrder: 'auto',
  section: 'messages',
  redact: { emails: true, phones: true, numbers: false, names: false, edits: false },
}

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return options.find((o) => o === v) ?? fallback
}

/** Persisted settings come from localStorage, which anyone can edit: keep only well-typed values. */
export function sanitize(raw: unknown, base: Settings): Settings {
  const r = record(raw)
  const rd = record(r.redact)
  return {
    appearance: oneOf(r.appearance, ['system', 'light', 'dark'], base.appearance),
    textSize: oneOf(r.textSize, ['small', 'medium', 'large'], base.textSize),
    renderMarkdown: bool(r.renderMarkdown, base.renderMarkdown),
    showTools: bool(r.showTools, base.showTools),
    showThinking: bool(r.showThinking, base.showThinking),
    myNames: Array.isArray(r.myNames)
      ? r.myNames.filter((n): n is string => typeof n === 'string' && n.length > 0).slice(0, 50)
      : base.myNames,
    dateOrder: oneOf(r.dateOrder, ['auto', 'dmy', 'mdy'], base.dateOrder),
    section: oneOf(r.section, ['messages', 'ai', 'docs'], base.section),
    redact: {
      emails: bool(rd.emails, base.redact.emails),
      phones: bool(rd.phones, base.redact.phones),
      numbers: bool(rd.numbers, base.redact.numbers),
      names: bool(rd.names, base.redact.names),
      edits: bool(rd.edits, base.redact.edits),
    },
  }
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `node --test src/lib/prefs.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 6: Create the store** `src/lib/settings.ts`

```ts
import { useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULTS, sanitize, type Settings } from './prefs.ts'

type Store = Settings & { update: (patch: Partial<Settings>) => void }

// Before settings existed, the theme toggle saved its choice under cv.theme.
function initial(): Settings {
  const t = localStorage.getItem('cv.theme')
  return { ...DEFAULTS, appearance: t === 'light' || t === 'dark' ? t : DEFAULTS.appearance }
}

export const useSettings = create<Store>()(
  persist((set) => ({ ...initial(), update: (patch) => set(patch) }), {
    name: 'parley.settings',
    version: 1,
    merge: (persisted, current) => ({ ...current, ...sanitize(persisted, current) }),
  }),
)

const DARK = '(prefers-color-scheme: dark)'
const subscribeDark = (onChange: () => void) => {
  const mq = matchMedia(DARK)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function useTheme(): 'light' | 'dark' {
  const appearance = useSettings((s) => s.appearance)
  const systemDark = useSyncExternalStore(subscribeDark, () => matchMedia(DARK).matches)
  return appearance === 'system' ? (systemDark ? 'dark' : 'light') : appearance
}

export const TEXT_SCALE = { small: 0.92, medium: 1, large: 1.15 } as const
```

- [ ] **Step 7: Use the system font everywhere except the brand**

Delete the line `font-family: var(--display);` from each of these rules, and leave every other declaration as it is:
- `src/App.module.css`: `.sheetTitle` (line 138) and `.noticeTitle` (line 237). Keep it in `.brand` (line 53).
- `src/components/Sidebar/Sidebar.module.css`: `.avatar` (line 63) and `.name` (line 85).
- `src/components/Toolbar/Toolbar.module.css`: `.title` (line 21).
- `src/components/DropZone/DropZone.module.css`: `.title` (line 34).
- `src/components/ConfirmDialog/ConfirmDialog.module.css`: `.title` (line 43).

In each of those rules, also change `font-weight: 650;` to `font-weight: 600;` if it's there: SF Pro has no 650 weight.

- [ ] **Step 8: Scale message text**

In `src/components/Thread/Thread.module.css`, in `.bubble`, replace `font-size: 13.5px;` with:

```css
  font-size: calc(13.5px * var(--text-scale, 1));
```

- [ ] **Step 9: Wire appearance into App**

In `src/App.tsx`:

1. Add the import `import { TEXT_SCALE, useSettings, useTheme } from './lib/settings.ts'`.
2. Delete `type Theme = 'dark' | 'light'`.
3. Delete `const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('cv.theme') === 'light' ? 'light' : 'dark'))`.
4. Replace the effect

```ts
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('cv.theme', theme)
  }, [theme])
```

with

```ts
  const theme = useTheme()
  const textSize = useSettings((s) => s.textSize)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.setProperty('--text-scale', String(TEXT_SCALE[textSize]))
    // index.html reads this before first paint, so the preloader opens in the right theme.
    localStorage.setItem('cv.theme', theme)
  }, [theme, textSize])
```

5. In the `<Toolbar … />` props, replace `onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}` with `onToggleTheme={() => useSettings.getState().update({ appearance: theme === 'dark' ? 'light' : 'dark' })}`. (Task 3 removes this button.)

- [ ] **Step 10: Follow the system theme before first paint**

In `index.html`, replace the line

```js
      document.documentElement.dataset.theme = localStorage.getItem('cv.theme') === 'light' ? 'light' : 'dark'
```

with

```js
      const saved = localStorage.getItem('cv.theme')
      document.documentElement.dataset.theme =
        saved === 'light' || saved === 'dark' ? saved : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
```

- [ ] **Step 11: Verify**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all tests pass, and no type or lint errors.
Manual: in `npm run dev`, the sun/moon button still switches themes and survives a reload. DevTools → Application → Local Storage shows a `parley.settings` key. Titles, contact names and avatars render in SF Pro, and only the "Parley" wordmark keeps Bricolage.

---

### Task 2: macOS controls and a shared dialog

**Files:**
- Create: `src/components/Controls/Controls.tsx`, `src/components/Controls/Controls.module.css`, `src/components/Dialog/Dialog.tsx`, `src/components/Dialog/Dialog.module.css`
- Modify: `src/index.css`, `src/components/DropZone/DropZone.tsx`, `src/components/DropZone/DropZone.module.css`, `src/components/ConfirmDialog/ConfirmDialog.tsx`, `src/components/ConfirmDialog/ConfirmDialog.module.css`, `src/components/Toolbar/Toolbar.module.css`

**Interfaces:**
- Produces: `Button({ variant?: 'default' | 'primary' | 'destructive', size?: 'regular' | 'large', ...buttonAttrs })`, `Segmented<T extends string>({ label, value, options: readonly { value: T; label: ReactNode }[], onChange, wide? })`, `Switch({ label, hint?, checked, onChange })`, `Dialog({ label, onClose, className?, children })`, and the shared sheet classes in `Dialog.module.css`: `dialog`, `title`, `sub`, `heading`, `field`, `input`, `note`, `actions`.

These are presentational and have no unit tests; they're checked by eye in Step 8.

- [ ] **Step 1: Add control colours** to `src/index.css`

In the dark `:root` block, after `--fill-hover: …;`, add:

```css
  --control: rgb(255 255 255 / 0.16);
  --control-selected: rgb(255 255 255 / 0.26);
```

In the `:root[data-theme='light']` block, after `--fill-hover: …;`, add:

```css
  --control: #ffffff;
  --control-selected: #ffffff;
```

- [ ] **Step 2: Create** `src/components/Controls/Controls.tsx`

```tsx
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react'
import styles from './Controls.module.css'

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'destructive'
  size?: 'regular' | 'large'
}

export function Button({ variant = 'default', size = 'regular', className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={cx(styles.button, styles[variant], size === 'large' && styles.large, className)} {...rest} />
}

type SegmentedProps<T extends string> = {
  label: string
  value: T
  options: readonly { value: T; label: ReactNode }[]
  onChange: (value: T) => void
  wide?: boolean
}

export function Segmented<T extends string>({ label, value, options, onChange, wide }: SegmentedProps<T>) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const i = options.findIndex((o) => o.value === value)
    const next = (i + (e.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length
    onChange(options[next].value)
    e.currentTarget.querySelectorAll('button')[next]?.focus()
  }
  return (
    <div className={cx(styles.segmented, wide && styles.wide)} role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          className={styles.segment}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

type SwitchProps = { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }

export function Switch({ label, hint, checked, onChange }: SwitchProps) {
  return (
    <label className={styles.switchRow}>
      <span className={styles.switchText}>
        {label}
        {hint && <span className={styles.hint}>{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className={styles.switch} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
```

- [ ] **Step 3: Create** `src/components/Controls/Controls.module.css`

```css
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 22px;
  min-width: 64px;
  padding: 0 10px;
  border: 0.5px solid var(--field-border);
  border-radius: 6px;
  background: var(--control);
  color: var(--label);
  font-size: 13px;
  line-height: 1;
  white-space: nowrap;
  box-shadow: 0 0.5px 1px rgb(0 0 0 / 0.14);
}

.large {
  height: 28px;
  min-width: 88px;
  padding: 0 16px;
  border-radius: 7px;
}

/* macOS darkens a pressed button instead of shrinking it. */
.button:active:not(:disabled) {
  filter: brightness(0.86);
}

.button:disabled {
  opacity: 0.45;
}

.primary {
  border-color: transparent;
  background: var(--accent) linear-gradient(rgb(255 255 255 / 0.14), transparent);
  color: #fff;
}

.destructive {
  border-color: transparent;
  background: var(--danger);
  color: #fff;
}

.segmented {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: var(--fill);
}

.wide {
  display: flex;
  width: 100%;
}

.segment {
  flex: 1;
  height: 20px;
  padding: 0 10px;
  border: none;
  border-radius: 5px;
  background: none;
  color: var(--label);
  font-size: 12px;
  white-space: nowrap;
}

.segment[aria-checked='true'] {
  background: var(--control-selected);
  box-shadow: 0 0.5px 1.5px rgb(0 0 0 / 0.2);
}

.switchRow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
}

.switchText {
  display: grid;
  gap: 2px;
}

.hint {
  font-size: 11px;
  color: var(--secondary);
}

.switch {
  appearance: none;
  position: relative;
  flex: none;
  width: 26px;
  height: 15px;
  margin: 0;
  border-radius: 8px;
  background: var(--fill-hover);
  transition: background-color 0.15s ease;
}

.switch::before {
  content: '';
  position: absolute;
  top: 1px;
  left: 1px;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0.5px 1.5px rgb(0 0 0 / 0.3);
  transition: translate 0.15s ease;
}

.switch:checked {
  background: var(--accent);
}

.switch:checked::before {
  translate: 11px 0;
}
```

- [ ] **Step 4: Create** `src/components/Dialog/Dialog.tsx`

```tsx
import { useEffect, useRef, type ReactNode } from 'react'
import styles from './Dialog.module.css'

type Props = { label: string; onClose: () => void; className?: string; children: ReactNode }

/** A modal sheet. To close it from inside, call `closest('dialog')?.close()` so `onClose` runs once. */
export function Dialog({ label, onClose, className, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className={[styles.dialog, className].filter(Boolean).join(' ')} onClose={onClose} aria-label={label}>
      {children}
    </dialog>
  )
}
```

- [ ] **Step 5: Create** `src/components/Dialog/Dialog.module.css`

```css
.dialog {
  width: min(440px, calc(100vw - 32px));
  max-height: calc(100dvh - 48px);
  padding: 20px;
  border: none;
  border-radius: 12px;
  background: var(--popover);
  color: var(--label);
  backdrop-filter: blur(30px) saturate(1.8);
  -webkit-backdrop-filter: blur(30px) saturate(1.8);
  box-shadow: var(--pop-shadow);
  overflow-y: auto;
}

.dialog[open] {
  animation: sheet-in 0.2s ease-out;
}

.dialog::backdrop {
  background: rgb(0 0 0 / 0.28);
}

@keyframes sheet-in {
  from {
    opacity: 0;
    translate: 0 -8px;
  }
}

.title {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
}

.sub {
  margin: 0 0 14px;
  font-size: 12px;
  color: var(--secondary);
}

.heading {
  margin: 16px 0 2px;
  font-size: 11px;
  font-weight: 600;
  color: var(--secondary);
}

.field {
  display: grid;
  gap: 4px;
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--secondary);
}

.input {
  height: 24px;
  padding: 0 8px;
  border: 0.5px solid var(--field-border);
  border-radius: 6px;
  background: var(--fill);
  color: var(--label);
  font-size: 13px;
}

.note {
  margin: 4px 0 10px;
  font-size: 11px;
  color: var(--secondary);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}
```

- [ ] **Step 6: Use `Button` in DropZone and ConfirmDialog**

`src/components/DropZone/DropZone.tsx`: add `import { Button } from '../Controls/Controls'`, then replace

```tsx
        <button className={styles.button} onClick={() => ref.current?.click()}>
          Choose Files…
        </button>
```

with

```tsx
        <Button variant="primary" size="large" onClick={() => ref.current?.click()}>
          Choose Files…
        </Button>
```

In `DropZone.module.css`, delete the `.button` rule (both blocks named `.button`) and `.button:active`.

`src/components/ConfirmDialog/ConfirmDialog.tsx`: add `import { Button } from '../Controls/Controls'`, then replace the two `<button …>` elements inside `.actions` with:

```tsx
        <Button size="large" autoFocus onClick={() => ref.current?.close()}>
          Cancel
        </Button>
        <Button
          size="large"
          variant={confirm.destructive ? 'destructive' : 'primary'}
          onClick={() => {
            confirm.onConfirm()
            ref.current?.close()
          }}
        >
          {confirm.action}
        </Button>
```

Keep the existing comment about Cancel taking focus above them. In `ConfirmDialog.module.css`, delete `.button`, `.button:active`, `.primary` and `.destructive`.

- [ ] **Step 7: Make toolbar buttons behave like macOS**

In `src/components/Toolbar/Toolbar.module.css`, replace

```css
.tool:active:not(:disabled) {
  background: var(--fill-hover);
  scale: 0.9;
}
```

with

```css
.tool:active:not(:disabled) {
  background: var(--fill-hover);
}

.tool[aria-pressed='true'] {
  background: var(--fill-hover);
  color: var(--accent);
}
```

and in the second `.tool { transition: … }` rule, delete the `scale 0.12s ease` entry (and the comma before it).

- [ ] **Step 8: Verify**

Run: `npm run typecheck && npm run lint`
Expected: no errors.
Manual: "Choose Files…" is a blue push button that darkens when pressed instead of shrinking. "Delete all data…" opens a confirm sheet with large Cancel and red Delete buttons, and Return doesn't delete. Toolbar icon buttons no longer shrink when clicked.

---

### Task 3: Menus, menu bar and keyboard shortcuts

**Files:**
- Create: `src/lib/menu.ts`, `src/lib/shortcut.ts`, `src/lib/shortcut.test.ts`, `src/components/Menu/Menu.tsx`, `src/components/Menu/Menu.module.css`, `src/components/MenuBar/MenuBar.tsx`, `src/components/MenuBar/MenuBar.module.css`, `src/components/FilePicker/FilePicker.tsx`
- Modify: `src/components/Toolbar/Toolbar.tsx` (full rewrite below), `src/components/Toolbar/Toolbar.module.css`, `src/App.tsx`, `src/App.module.css`

**Interfaces:**
- Consumes: `useSettings` (Task 1).
- Produces: `MenuItem` (`{ type?: 'item'; label; run; shortcut?; disabled?; checked?; danger? } | { type: 'separator' }`), `SEPARATOR`, `placeMenu(id, rect, align?)`, `openMenu(id, rect, align?)`, `getAnchor(id)`, `matches(shortcut, event)`, `<Menu id label items menubar? onClose? />`, `MenuDef` (`{ label: string; title: ReactNode; items: readonly MenuItem[] }`), `<MenuBar menus />`, `<FilePicker pickRef onFiles directory? />`. In App: `fileItems`, `menus`, `moreItems`, `addRef`, `replaceRef`, `focusSearch`.

- [ ] **Step 1: Write the failing test** at `src/lib/shortcut.test.ts`

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matches } from './shortcut.ts'

const key = (k: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
})

test('⌘ matches Command or Control; modifiers must match exactly', () => {
  assert.equal(matches('⌘O', key('o', { metaKey: true })), true)
  assert.equal(matches('⌘O', key('o', { ctrlKey: true })), true)
  assert.equal(matches('⌘O', key('o')), false)
  assert.equal(matches('⌘O', key('O', { metaKey: true, shiftKey: true })), false)
  assert.equal(matches('⇧⌘E', key('E', { metaKey: true, shiftKey: true })), true)
  assert.equal(matches('⌘,', key(',', { metaKey: true })), true)
  assert.equal(matches('⌘P', key('p', { metaKey: true, altKey: true })), false)
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --test src/lib/shortcut.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `src/lib/shortcut.ts`

```ts
type KeyLike = { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }

/** "⇧⌘E" → does this key event trigger it? ⌘ also accepts Ctrl, so shortcuts work off a Mac. */
export function matches(shortcut: string, e: KeyLike): boolean {
  const key = shortcut.replace(/[⌘⇧]/g, '')
  return (
    shortcut.includes('⌘') === (e.metaKey || e.ctrlKey) &&
    shortcut.includes('⇧') === e.shiftKey &&
    !e.altKey &&
    e.key.toLowerCase() === key.toLowerCase()
  )
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `node --test src/lib/shortcut.test.ts`
Expected: PASS.

- [ ] **Step 5: Create** `src/lib/menu.ts`

```ts
export type MenuItem =
  | { type?: 'item'; label: string; run: () => void; shortcut?: string; disabled?: boolean; checked?: boolean; danger?: boolean }
  | { type: 'separator' }

export const SEPARATOR: MenuItem = { type: 'separator' }

export type Anchor = { rect: DOMRect; align: 'start' | 'end' }
const anchors = new Map<string, Anchor>()

/** Call from an invoker's click: the popover opens right after the click handler and reads this to place itself. */
export function placeMenu(id: string, rect: DOMRect, align: Anchor['align'] = 'start') {
  anchors.set(id, { rect, align })
}

export const getAnchor = (id: string) => anchors.get(id)

export function openMenu(id: string, rect: DOMRect, align: Anchor['align'] = 'start') {
  placeMenu(id, rect, align)
  const el = document.getElementById(id)
  if (el && !el.matches(':popover-open')) el.showPopover()
}
```

- [ ] **Step 6: Create** `src/components/Menu/Menu.tsx`

```tsx
import { useEffect, useEffectEvent, useRef, type KeyboardEvent } from 'react'
import { getAnchor, type MenuItem } from '../../lib/menu.ts'
import styles from './Menu.module.css'

type Props = { id: string; label: string; items: readonly MenuItem[]; menubar?: boolean; onClose?: () => void }

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

export function Menu({ id, label, items, menubar, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const closed = useEffectEvent(() => onClose?.())

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const before = (e: Event) => {
      const a = getAnchor(id)
      if (!(e instanceof ToggleEvent) || e.newState !== 'open' || !a) return
      el.style.top = `${a.rect.bottom + 4}px`
      el.style.left = a.align === 'start' ? `${a.rect.left}px` : 'auto'
      el.style.right = a.align === 'end' ? `${innerWidth - a.rect.right}px` : 'auto'
    }
    const toggled = (e: Event) => {
      if (!(e instanceof ToggleEvent)) return
      if (e.newState === 'closed') return closed()
      // Keep the whole menu on screen, e.g. a context menu opened near the bottom edge.
      const r = el.getBoundingClientRect()
      if (r.right > innerWidth - 4) {
        el.style.left = `${Math.max(4, innerWidth - r.width - 4)}px`
        el.style.right = 'auto'
      }
      if (r.bottom > innerHeight - 4) el.style.top = `${Math.max(4, innerHeight - r.height - 4)}px`
      el.focus()
    }
    el.addEventListener('beforetoggle', before)
    el.addEventListener('toggle', toggled)
    return () => {
      el.removeEventListener('beforetoggle', before)
      el.removeEventListener('toggle', toggled)
    }
  }, [id])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    if (!buttons.length) return
    const i = buttons.findIndex((b) => b === document.activeElement)
    const last = buttons.length - 1
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'ArrowDown' ? (i + 1) % buttons.length : i <= 0 ? last : i - 1
    buttons[next].focus()
  }

  return (
    <div
      id={id}
      ref={ref}
      popover="auto"
      role="menu"
      aria-label={label}
      tabIndex={-1}
      data-menubar={menubar ? '' : undefined}
      className={styles.menu}
      onKeyDown={onKeyDown}
    >
      {items.map((it, i) =>
        it.type === 'separator' ? (
          <hr key={i} className={styles.sep} />
        ) : (
          <button
            key={i}
            type="button"
            role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={it.checked}
            disabled={it.disabled}
            className={cx(styles.item, it.danger && styles.danger)}
            onClick={() => {
              ref.current?.hidePopover()
              it.run()
            }}
          >
            <span className={styles.check} aria-hidden>
              {it.checked ? '✓' : ''}
            </span>
            <span className={styles.label}>{it.label}</span>
            {it.shortcut && <kbd className={styles.shortcut}>{it.shortcut}</kbd>}
          </button>
        ),
      )}
    </div>
  )
}
```

- [ ] **Step 7: Create** `src/components/Menu/Menu.module.css`

```css
.menu {
  position: fixed;
  inset: auto;
  margin: 0;
  min-width: 220px;
  padding: 5px;
  border: none;
  border-radius: 10px;
  outline: none;
  background: var(--popover);
  color: var(--label);
  backdrop-filter: blur(30px) saturate(1.8);
  -webkit-backdrop-filter: blur(30px) saturate(1.8);
  box-shadow: var(--pop-shadow);
}

.menu:popover-open {
  animation: menu-in 0.12s ease-out;
}

@keyframes menu-in {
  from {
    opacity: 0;
  }
}

.item {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  height: 24px;
  padding: 0 10px 0 4px;
  border: none;
  border-radius: 5px;
  background: none;
  font-size: 13px;
  text-align: left;
}

.item:hover:not(:disabled),
.item:focus-visible {
  background: var(--accent);
  color: #fff;
  box-shadow: none;
}

.item:disabled {
  opacity: 0.35;
}

.check {
  flex: none;
  width: 16px;
  font-size: 12px;
  text-align: center;
}

.label {
  flex: 1;
  white-space: nowrap;
}

.shortcut {
  margin-left: 24px;
  font: inherit;
  font-size: 12px;
  letter-spacing: 0.05em;
  color: var(--tertiary);
}

.item:hover:not(:disabled) .shortcut,
.item:focus-visible .shortcut {
  color: rgb(255 255 255 / 0.8);
}

.danger {
  color: var(--danger);
}

.danger:hover:not(:disabled),
.danger:focus-visible {
  background: var(--danger);
}

.sep {
  height: 0.5px;
  margin: 4px 9px;
  border: none;
  background: var(--separator);
}
```

- [ ] **Step 8: Create** `src/components/MenuBar/MenuBar.tsx`

```tsx
import type { ReactNode } from 'react'
import { openMenu, placeMenu, type MenuItem } from '../../lib/menu.ts'
import { Menu } from '../Menu/Menu'
import styles from './MenuBar.module.css'

export type MenuDef = { label: string; title: ReactNode; items: readonly MenuItem[] }

export function MenuBar({ menus }: { menus: readonly MenuDef[] }) {
  return (
    <nav className={styles.bar} aria-label="Menu bar">
      {menus.map((m) => {
        const id = `menubar-${m.label.toLowerCase()}`
        return (
          <span key={id} className={styles.slot}>
            <button
              type="button"
              className={styles.title}
              popoverTarget={id}
              onClick={(e) => placeMenu(id, e.currentTarget.getBoundingClientRect())}
              onPointerEnter={(e) => {
                // As on macOS: once one menu is open, pointing at another title switches to it.
                const open = document.querySelector('[data-menubar]:popover-open')
                if (open && open.id !== id) openMenu(id, e.currentTarget.getBoundingClientRect())
              }}
            >
              {m.title}
            </button>
            <Menu id={id} label={m.label} items={m.items} menubar />
          </span>
        )
      })}
    </nav>
  )
}
```

- [ ] **Step 9: Create** `src/components/MenuBar/MenuBar.module.css`

```css
.bar {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 26px;
  padding: 0 10px;
  flex: none;
  background: rgb(0 0 0 / 0.22);
  backdrop-filter: blur(30px) saturate(1.6);
  -webkit-backdrop-filter: blur(30px) saturate(1.6);
  color: rgb(255 255 255 / 0.92);
  user-select: none;
}

:root[data-theme='light'] .bar {
  background: rgb(255 255 255 / 0.45);
  color: rgb(0 0 0 / 0.86);
}

.slot {
  display: contents;
}

.title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  padding: 0 9px;
  border: none;
  border-radius: 5px;
  background: none;
  font-size: 13px;
}

.slot:first-child .title {
  font-weight: 700;
}

.title:has(+ :popover-open) {
  background: rgb(255 255 255 / 0.2);
}

:root[data-theme='light'] .title:has(+ :popover-open) {
  background: rgb(0 0 0 / 0.1);
}

@media (max-width: 900px) {
  .bar {
    display: none;
  }
}
```

- [ ] **Step 10: Create** `src/components/FilePicker/FilePicker.tsx`

```tsx
import type { RefObject } from 'react'

export const CHAT_ACCEPT = '.jsonl,.ndjson,.json,.txt'

type Props = { pickRef: RefObject<HTMLInputElement | null>; onFiles: (files: File[]) => void; directory?: boolean }

export function FilePicker({ pickRef, onFiles, directory }: Props) {
  return (
    <input
      ref={(el) => {
        pickRef.current = el
        // webkitdirectory isn't in React's types; it lets people pick a whole folder such as ~/.claude/projects.
        if (el && directory) el.setAttribute('webkitdirectory', '')
      }}
      type="file"
      multiple
      accept={directory ? undefined : CHAT_ACCEPT}
      hidden
      onChange={(e) => {
        const files = [...(e.currentTarget.files ?? [])]
        e.currentTarget.value = ''
        if (files.length) onFiles(files)
      }}
    />
  )
}
```

If `react/only-export-components` warns about `CHAT_ACCEPT`, leave it: the rule allows constant exports (`allowConstantExport: true` in `.oxlintrc.json`).

- [ ] **Step 11: Rewrite** `src/components/Toolbar/Toolbar.tsx` in full

```tsx
import type { RefObject } from 'react'
import { placeMenu, type MenuItem } from '../../lib/menu.ts'
import { Menu } from '../Menu/Menu'
import styles from './Toolbar.module.css'

const PATHS = {
  import: 'M10 3v9m0 0L6.5 8.5M10 12l3.5-3.5M4 13v2.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V13',
  export: 'M10 12V3m0 0L6.5 6.5M10 3l3.5 3.5M4 10v5.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V10',
  search: 'M8.5 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm8.5 3-4.2-4.2',
  filter: 'M3.5 6h13M6 10h8m-5.5 4h3',
  calendar: 'M4.5 5h11A1.5 1.5 0 0 1 17 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5ZM3 8.5h14M7 3v3m6-3v3',
  clear: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-2.5-10.5 5 5m0-5-5 5',
  more: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM6.6 10h.01M10 10h.01m3.4 0h.01',
} as const

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}

function ClearButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className={styles.clear} onClick={onClick} aria-label={label} title={label}>
      <Icon name="clear" size={14} />
    </button>
  )
}

export function TrafficLights({ zoomed, onZoom }: { zoomed: boolean; onZoom: () => void }) {
  return (
    <div className={styles.lights}>
      <span className={styles.close} aria-hidden />
      <span className={styles.minimize} aria-hidden />
      <button
        className={styles.zoom}
        onClick={onZoom}
        aria-label={zoomed ? 'Exit full window' : 'Fill the screen'}
        title={zoomed ? 'Exit full window' : 'Fill the screen'}
      />
    </div>
  )
}

type SearchProps = {
  searchRef: RefObject<HTMLInputElement | null>
  query: string
  onQuery: (q: string) => void
}

export function SearchField({ searchRef, query, onQuery }: SearchProps) {
  return (
    <label className={styles.field}>
      <Icon name="search" size={14} />
      <input
        ref={searchRef}
        type="search"
        placeholder="Search"
        aria-label="Search messages and contacts"
        title="Search messages and contacts (⌘F)"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
      />
      {query && <ClearButton label="Clear search" onClick={() => onQuery('')} />}
    </label>
  )
}

type ToolbarProps = {
  title: string
  subtitle: string
  from: string
  to: string
  onRange: (from: string, to: string) => void
  contactFilter: string
  onContactFilter: (f: string) => void
  onAddFiles: () => void
  onExportView: (() => void) | null
  moreItems: readonly MenuItem[]
}

export function Toolbar(p: ToolbarProps) {
  return (
    <header className={styles.toolbar}>
      <div className={styles.titles}>
        <span key={p.title} className={styles.title}>
          {p.title}
        </span>
        {p.subtitle && <span className={styles.subtitle}>{p.subtitle}</span>}
      </div>
      <label className={`${styles.field} ${styles.compact}`}>
        <Icon name="filter" size={14} />
        <input placeholder="Filter contacts" aria-label="Filter contacts" value={p.contactFilter} onChange={(e) => p.onContactFilter(e.target.value)} />
        {p.contactFilter && <ClearButton label="Clear contact filter" onClick={() => p.onContactFilter('')} />}
      </label>
      <div className={`${styles.field} ${styles.dates}`} role="group" aria-label="Date range">
        <Icon name="calendar" size={14} />
        <input type="date" aria-label="From date" value={p.from} max={p.to || undefined} onChange={(e) => p.onRange(e.target.value, p.to)} />
        <span className={styles.dash}>–</span>
        <input type="date" aria-label="To date" value={p.to} min={p.from || undefined} onChange={(e) => p.onRange(p.from, e.target.value)} />
        {(p.from || p.to) && <ClearButton label="Clear date range" onClick={() => p.onRange('', '')} />}
      </div>
      <div className={styles.buttons}>
        <button className={styles.tool} onClick={p.onAddFiles} aria-label="Add files" title="Add files, merged by date and time (⌘O)">
          <Icon name="import" size={17} />
        </button>
        <button
          className={styles.tool}
          onClick={p.onExportView ?? undefined}
          disabled={!p.onExportView}
          aria-label="Export conversation"
          title="Export this conversation as .jsonl (⌘E)"
        >
          <Icon name="export" size={17} />
        </button>
        <button
          className={styles.tool}
          popoverTarget="more-actions"
          aria-label="More actions"
          title="More actions"
          onClick={(e) => placeMenu('more-actions', e.currentTarget.getBoundingClientRect(), 'end')}
        >
          <Icon name="more" size={17} />
        </button>
      </div>
      <Menu id="more-actions" label="More actions" items={p.moreItems} />
    </header>
  )
}
```

In `src/components/Toolbar/Toolbar.module.css`, delete these rules, which moved into `Menu.module.css`: `.menu`, `.menu:popover-open`, `@keyframes menu-in`, `.menuItem`, `.menuItem svg`, `.menuItem:hover…/.menuItem:focus-visible`, `.menuItem:hover… svg …`, `.menuItem:disabled`, `.menuHint`, `.danger`, `.danger svg`, `.danger:hover:not(:disabled)`, `.menuSep`.

- [ ] **Step 12: Put the menu bar above the window**

In `src/App.module.css`, replace

```css
.desktop {
  height: 100vh;
  height: 100dvh;
  display: flex;
  padding: 28px;
  background: var(--wallpaper);
}
```

with

```css
.desktop {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--wallpaper);
}

.stage {
  flex: 1;
  min-height: 0;
  display: flex;
  padding: 28px;
}
```

Replace `.zoomed { padding: 0; }` with `.zoomed .stage { padding: 0; }`. Inside `@media (max-width: 900px)`, change the selector `.desktop` to `.stage`.

- [ ] **Step 13: Wire menus into App**

In `src/App.tsx`:

1. Keep the existing Toolbar imports, and add:

```ts
import { useEffectEvent } from 'react'
import { FilePicker } from './components/FilePicker/FilePicker'
import { MenuBar, type MenuDef } from './components/MenuBar/MenuBar'
import { SEPARATOR, type MenuItem } from './lib/menu.ts'
import { matches } from './lib/shortcut.ts'
```

(Merge `useEffectEvent` into the existing `react` import line instead of adding a second one.)

2. After `const searchRef = useRef<HTMLInputElement>(null)`, add:

```ts
  const addRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  const appearance = useSettings((s) => s.appearance)
  const update = useSettings((s) => s.update)
  const focusSearch = () => {
    searchRef.current?.focus()
    searchRef.current?.select()
  }
```

3. In the existing `onKey` handler, delete the whole `if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { … }` block: the Find menu item owns ⌘F now.

4. Directly before `useEffect(() => { document.title = …`, add:

```ts
  const fileItems: MenuItem[] = [
    { label: 'Add Files…', shortcut: '⌘O', run: () => addRef.current?.click() },
    { label: 'Replace with New Files…', run: () => replaceRef.current?.click() },
    SEPARATOR,
    { label: 'Export Conversation', shortcut: '⌘E', disabled: !(current && thread.length), run: exportView },
    { label: 'Export Everything', shortcut: '⇧⌘E', disabled: !byContact.size, run: exportAll },
    SEPARATOR,
    { label: 'Refresh', run: refresh },
  ]
  const deleteItem: MenuItem = { label: 'Delete All Data…', danger: true, disabled: !byContact.size, run: deleteAll }
  const menus: MenuDef[] = [
    {
      label: 'Parley',
      title: (
        <>
          <img src="/favicon.svg" alt="" width={14} height={14} />
          Parley
        </>
      ),
      items: [deleteItem],
    },
    { label: 'File', title: 'File', items: fileItems },
    { label: 'Edit', title: 'Edit', items: [{ label: 'Find', shortcut: '⌘F', run: focusSearch }] },
    {
      label: 'View',
      title: 'View',
      items: [
        { label: 'Automatic Appearance', checked: appearance === 'system', run: () => update({ appearance: 'system' }) },
        { label: 'Light', checked: appearance === 'light', run: () => update({ appearance: 'light' }) },
        { label: 'Dark', checked: appearance === 'dark', run: () => update({ appearance: 'dark' }) },
        SEPARATOR,
        { label: zoomed ? 'Exit Full Window' : 'Fill Screen', run: () => setZoomed((z) => !z) },
      ],
    },
  ]
  const moreItems: MenuItem[] = [...fileItems, SEPARATOR, deleteItem]

  const onShortcut = useEffectEvent((e: KeyboardEvent) => {
    for (const it of menus.flatMap((m) => m.items)) {
      if (it.type === 'separator' || !it.shortcut || it.disabled || !matches(it.shortcut, e)) continue
      e.preventDefault()
      it.run()
      return
    }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onShortcut(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
```

5. In the JSX, wrap `.window` in the stage and add the menu bar:

```tsx
      {!zoomed && <MenuBar menus={menus} />}
      <div className={styles.stage}>
        <div className={styles.window}>
          {/* …everything that was inside .window, unchanged… */}
        </div>
      </div>
```

6. Replace the `<Toolbar … />` element with:

```tsx
          <Toolbar
            title={current ?? 'Parley'}
            subtitle={current ? `${thread.length.toLocaleString()} ${thread.length === 1 ? 'message' : 'messages'}` : ''}
            from={from}
            to={to}
            onRange={(f, t) => {
              setFrom(f)
              setTo(t)
            }}
            contactFilter={contactFilter}
            onContactFilter={setContactFilter}
            onAddFiles={() => addRef.current?.click()}
            onExportView={current && thread.length ? exportView : null}
            moreItems={moreItems}
          />
```

7. Just before `{confirm && <ConfirmDialog …/>}`, add:

```tsx
      <FilePicker pickRef={addRef} onFiles={(files) => void importFiles(files)} />
      <FilePicker pickRef={replaceRef} onFiles={replaceWith} />
```

8. Delete the now-unused `theme` read from the Toolbar props (it no longer takes `theme`/`onToggleTheme`). Keep `const theme = useTheme()` for the effect from Task 1.

- [ ] **Step 14: Verify**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, no errors.
Manual (in Chrome and Safari):
- A translucent menu bar shows **Parley File Edit View** above the window, with Parley in bold.
- Clicking File opens its menu, and moving the pointer to View switches menus.
- Esc or a click outside closes the menu. Arrow keys move through items, and Return runs one.
- ⌘O opens the file picker and ⌘F focuses search. If a browser keeps a shortcut for itself (watch ⌘O in Safari), note it in the README in Task 15. Don't work around it.
- View → Light or Dark switches the theme and shows a ✓ against the current choice.
- The toolbar's ⋯ menu opens under its button, aligned right.
- Below 900px wide the menu bar hides and ⋯ still offers everything.
- Fill Screen hides the menu bar.

---

### Task 4: Settings window

**Files:**
- Create: `src/components/Settings/Settings.tsx`, `src/components/Settings/Settings.module.css`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `useSettings` (Task 1), `Button`, `Segmented`, `Switch`, `Dialog` + `Dialog.module.css` (Task 2), `menus`, `moreItems`, `deleteAll` (Task 3).
- Produces: `<Settings onClose onDeleteAll />`, plus App state `settingsOpen`.

- [ ] **Step 1: Create** `src/components/Settings/Settings.tsx`

```tsx
import { useEffect, useState, type ReactNode } from 'react'
import { useSettings } from '../../lib/settings.ts'
import { Button, Segmented, Switch } from '../Controls/Controls'
import { Dialog } from '../Dialog/Dialog'
import sheet from '../Dialog/Dialog.module.css'
import styles from './Settings.module.css'

type Tab = 'general' | 'messages' | 'import' | 'data'
const TABS: { id: Tab; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'messages', label: 'Messages' },
  { id: 'import', label: 'Import' },
  { id: 'data', label: 'Data' },
]

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <span className={styles.rowLabel}>{label}</span>
      <span>{children}</span>
    </div>
  )
}

function GeneralPane() {
  const appearance = useSettings((s) => s.appearance)
  const textSize = useSettings((s) => s.textSize)
  const update = useSettings((s) => s.update)
  return (
    <>
      <Row label="Appearance">
        <Segmented
          label="Appearance"
          value={appearance}
          onChange={(v) => update({ appearance: v })}
          options={[
            { value: 'system', label: 'Automatic' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Row>
      <Row label="Message text">
        <Segmented
          label="Message text size"
          value={textSize}
          onChange={(v) => update({ textSize: v })}
          options={[
            { value: 'small', label: 'Small' },
            { value: 'medium', label: 'Medium' },
            { value: 'large', label: 'Large' },
          ]}
        />
      </Row>
    </>
  )
}

function MessagesPane() {
  const s = useSettings()
  return (
    <>
      <Switch
        label="Format AI replies"
        hint="Headings, lists, tables and code in Claude Code and ChatGPT chats"
        checked={s.renderMarkdown}
        onChange={(v) => s.update({ renderMarkdown: v })}
      />
      <Switch label="Show tool calls" hint="Commands, file reads and searches the assistant ran" checked={s.showTools} onChange={(v) => s.update({ showTools: v })} />
      <Switch label="Show thinking" hint="The model’s reasoning, when the export includes it" checked={s.showThinking} onChange={(v) => s.update({ showThinking: v })} />
    </>
  )
}

function ImportPane() {
  const myNames = useSettings((s) => s.myNames)
  const dateOrder = useSettings((s) => s.dateOrder)
  const update = useSettings((s) => s.update)
  const [draft, setDraft] = useState('')
  const add = () => {
    const n = draft.trim()
    if (n && !myNames.includes(n)) update({ myNames: [...myNames, n] })
    setDraft('')
  }
  return (
    <>
      <h3 className={sheet.heading}>Your names</h3>
      <p className={sheet.note}>WhatsApp messages from these names are shown as yours.</p>
      {myNames.length > 0 && (
        <ul className={styles.names}>
          {myNames.map((n) => (
            <li key={n} className={styles.name}>
              {n}
              <button className={styles.remove} aria-label={`Remove ${n}`} onClick={() => update({ myNames: myNames.filter((x) => x !== n) })}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className={styles.addRow}
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input className={sheet.input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Name as it appears in exports" aria-label="Add a name" />
        <Button type="submit" disabled={!draft.trim()}>
          Add
        </Button>
      </form>
      <Row label="WhatsApp dates">
        <Segmented
          label="WhatsApp date order"
          value={dateOrder}
          onChange={(v) => update({ dateOrder: v })}
          options={[
            { value: 'auto', label: 'Automatic' },
            { value: 'dmy', label: 'Day first' },
            { value: 'mdy', label: 'Month first' },
          ]}
        />
      </Row>
      <p className={sheet.note}>Only used when every date in a chat could be read either way, like 03/04/2024.</p>
    </>
  )
}

function DataPane({ onDeleteAll }: { onDeleteAll: (() => void) | null }) {
  const [used, setUsed] = useState<number | null>(null)
  useEffect(() => {
    let live = true
    navigator.storage.estimate().then(
      (e) => live && setUsed(e.usage ?? null),
      () => live && setUsed(null),
    )
    return () => {
      live = false
    }
  }, [])
  return (
    <>
      <Row label="Stored in this browser">{used === null ? '—' : `${(used / 1e6).toFixed(1)} MB`}</Row>
      <p className={sheet.note}>Messages, documents, edits and drafts stay on this device. Nothing is uploaded.</p>
      <Button variant="destructive" disabled={!onDeleteAll} onClick={onDeleteAll ?? undefined}>
        Delete All Data…
      </Button>
    </>
  )
}

export function Settings({ onClose, onDeleteAll }: { onClose: () => void; onDeleteAll: (() => void) | null }) {
  const [tab, setTab] = useState<Tab>('general')
  return (
    <Dialog label="Settings" onClose={onClose} className={styles.window}>
      <nav className={styles.tabs} aria-label="Settings sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={styles.tab} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <div className={styles.pane}>
        {tab === 'general' && <GeneralPane />}
        {tab === 'messages' && <MessagesPane />}
        {tab === 'import' && <ImportPane />}
        {tab === 'data' && <DataPane onDeleteAll={onDeleteAll} />}
      </div>
      <div className={sheet.actions}>
        <Button size="large" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
          Done
        </Button>
      </div>
    </Dialog>
  )
}
```

- [ ] **Step 2: Create** `src/components/Settings/Settings.module.css`

```css
.window {
  width: min(520px, calc(100vw - 32px));
}

.tabs {
  display: flex;
  justify-content: center;
  gap: 4px;
  margin: -6px 0 14px;
  padding-bottom: 10px;
  border-bottom: 0.5px solid var(--separator);
}

.tab {
  padding: 4px 12px;
  border: none;
  border-radius: 6px;
  background: none;
  color: var(--secondary);
  font-size: 12px;
}

.tab[aria-pressed='true'] {
  background: var(--fill-hover);
  color: var(--accent);
}

.pane {
  min-height: 180px;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 0;
}

.rowLabel {
  color: var(--label);
}

.names {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 6px 0 8px;
  padding: 0;
  list-style: none;
}

.name {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 10px;
  border-radius: 999px;
  background: var(--fill-hover);
  font-size: 12px;
}

.remove {
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: none;
  color: var(--secondary);
}

.remove:hover {
  background: var(--fill-hover);
  color: var(--label);
}

.addRow {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}

.addRow input {
  flex: 1;
}
```

- [ ] **Step 3: Open settings from the menus and ⌘,**

In `src/App.tsx`:

1. Add `import { Settings } from './components/Settings/Settings'`.
2. Add state: `const [settingsOpen, setSettingsOpen] = useState(false)`.
3. Change the Parley menu's `items: [deleteItem]` to:

```ts
      items: [{ label: 'Settings…', shortcut: '⌘,', run: () => setSettingsOpen(true) }, SEPARATOR, deleteItem],
```

4. Change `moreItems` to `[...fileItems, SEPARATOR, { label: 'Settings…', shortcut: '⌘,', run: () => setSettingsOpen(true) }, deleteItem]`.
5. Next to `{confirm && …}` in the JSX, add:

```tsx
      {settingsOpen && (
        <Settings
          onClose={() => setSettingsOpen(false)}
          onDeleteAll={
            byContact.size
              ? () => {
                  setSettingsOpen(false)
                  deleteAll()
                }
              : null
          }
        />
      )}
```

- [ ] **Step 4: Verify**

Run: `npm run typecheck && npm run lint`
Expected: no errors.
Manual:
- ⌘, and Parley → Settings… both open the window. If Chrome keeps ⌘, for its own settings, the menu item is enough; note that in Task 15.
- Changing appearance applies at once and survives a reload.
- Large text makes bubbles bigger.
- Adding and removing a name works and persists.
- Data shows a size in MB. Delete All Data… closes Settings and shows the confirm sheet.
- Done and Esc both close the window.

---

### Task 5: Data model for senders, kinds, titles and stable ids

**Files:**
- Modify: `src/lib/types.ts`, `src/lib/parse.ts`, `src/lib/parse.test.ts`, `src/lib/rows.ts`, `src/lib/rows.test.ts`

**Interfaces:**
- Produces: `Kind = 'system' | 'tool' | 'thinking'`. `Msg` gains optional `from?: string`, `kind?: Kind`, `format?: 'md'` and `title?: string`. `msgId(name, ts, text, from?, n = 0): string`. `toMsg`/`parseLine` accept optional `id`, `from`, `kind`, `format` and `title`, and `toJsonl` writes them. `buildRows` starts a new run when `from` or `kind` changes.

- [ ] **Step 1: Write the failing tests.** Append to `src/lib/parse.test.ts`, and add `msgId` to its import from `./parse.ts`:

```ts
test('msgId keeps the original id for 1:1 messages and separates senders and repeats', () => {
  assert.equal(msgId('Ana', 5, 'hi'), hashKey('Ana', 5, 'hi'))
  assert.notEqual(msgId('Group', 5, 'ok', 'Ana'), msgId('Group', 5, 'ok', 'Sam'))
  assert.notEqual(msgId('Group', 5, 'ok', 'Ana', 0), msgId('Group', 5, 'ok', 'Ana', 1))
})

test('parseLine reads optional from, kind, format, title and id, and rejects bad ones', () => {
  const m = parseLine('{"id":"abc.123","name":"claude:s1","title":"Fix it","from":"Claude","kind":"tool","format":"md","at":"2024-03-01T10:00:00Z","text":"Read · a.ts"}')
  assert.equal(m?.id, 'abc.123')
  assert.equal(m?.from, 'Claude')
  assert.equal(m?.kind, 'tool')
  assert.equal(m?.format, 'md')
  assert.equal(m?.title, 'Fix it')
  assert.equal(parseLine('{"name":"A","at":"2024-01-01","text":"x","kind":"weird"}'), null)
  assert.equal(parseLine('{"name":"A","at":"2024-01-01","text":"x","format":"html"}'), null)
  assert.equal(parseLine('{"name":"A","at":"2024-01-01","text":"x","from":3}'), null)
  assert.equal(parseLine('{"name":"A","at":"2024-01-01","text":"x","id":"<script>"}'), null)
})

test('toJsonl round-trips the new fields and the id', () => {
  const m = parseLine('{"name":"Goa Trip","from":"Ana","mine":false,"at":"2024-03-01T10:00:00Z","text":"hi"}')
  assert.ok(m)
  const back = parseLine(toJsonl([m], new Map()).trim())
  assert.equal(back?.id, m.id)
  assert.equal(back?.from, 'Ana')
})
```

Append to `src/lib/rows.test.ts`:

```ts
test('buildRows starts a new run when the sender or the kind changes', () => {
  const g = (from: string, kind?: Msg['kind']): Msg => {
    const m: Msg = { ...msg('Goa Trip', false, '2024-03-01T12:00:00Z'), from }
    if (kind) m.kind = kind
    return m
  }
  const rows = buildRows([g('Ana'), g('Ana'), g('Sam'), g('Sam', 'tool')])
  assert.deepEqual(
    rows.map((r) => (r.kind === 'day' ? 'day' : r.first ? 'F' : '-')),
    ['day', 'F', '-', 'F', 'F'],
  )
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test`
Expected: FAIL. `msgId` isn't exported, the kind/format/title fields are undefined, and the last row isn't marked `F`.

- [ ] **Step 3: Extend** `src/lib/types.ts` (full file)

```ts
export type Kind = 'system' | 'tool' | 'thinking'

export type Msg = {
  id: string
  /** Conversation key, unique per conversation; shown as the name unless `title` is set. */
  name: string
  mine: boolean
  at: string
  text: string
  ts: number
  seq: number
  /** Who sent it, when that isn't simply the conversation: group members, or an AI assistant. */
  from?: string
  kind?: Kind
  /** 'md' renders as Markdown; absent is plain text with links. */
  format?: 'md'
  /** Readable name for conversations whose key isn't, e.g. `claude:<session id>`. */
  title?: string
}

export type Overrides = ReadonlyMap<string, string>
```

- [ ] **Step 4: Extend** `src/lib/parse.ts`

Change the import to `import type { Kind, Msg } from './types.ts'`. After `hashKey`, add:

```ts
/** 1:1 messages keep `hashKey(name, ts, text)`, so archives saved before senders existed keep their ids and edits. */
export function msgId(name: string, ts: number, text: string, from?: string, n = 0): string {
  return from === undefined && n === 0 ? hashKey(name, ts, text) : hashKey(`${name}\u0000${from ?? ''}\u0000${n}`, ts, text)
}

const isKind = (v: unknown): v is Kind => v === 'system' || v === 'tool' || v === 'thinking'
// Ids from files are trusted only in the shape hashKey and the importers produce.
const ID_RE = /^[\w.:-]{1,100}$/
```

Replace `toMsg` with:

```ts
/** `seq` is the line's position in its import; it orders messages that share a timestamp. */
export function toMsg(raw: unknown, seq = 0): Msg | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { id, name, mine, at, text, from, kind, format, title } = raw as Record<string, unknown>
  if (typeof name !== 'string' || typeof at !== 'string' || typeof text !== 'string') return null
  if (mine !== undefined && typeof mine !== 'boolean') return null
  if (from !== undefined && typeof from !== 'string') return null
  if (title !== undefined && typeof title !== 'string') return null
  if (kind !== undefined && !isKind(kind)) return null
  if (format !== undefined && format !== 'md') return null
  if (id !== undefined && !(typeof id === 'string' && ID_RE.test(id))) return null
  const ts = parseAt(at)
  if (ts === null) return null
  const sender = typeof from === 'string' ? from : undefined
  const m: Msg = { id: typeof id === 'string' ? id : msgId(name, ts, text, sender), name, mine: mine === true, at, text, ts, seq }
  if (sender !== undefined) m.from = sender
  if (isKind(kind)) m.kind = kind
  if (format === 'md') m.format = 'md'
  if (typeof title === 'string') m.title = title
  return m
}
```

Replace `toJsonl` with:

```ts
export function toJsonl(msgs: readonly Msg[], overrides: ReadonlyMap<string, string>): string {
  return (
    msgs
      .map((m) =>
        JSON.stringify({
          id: m.id,
          name: m.name,
          title: m.title,
          from: m.from,
          mine: m.mine,
          at: m.at,
          kind: m.kind,
          format: m.format,
          text: overrides.get(m.id) ?? m.text,
        }),
      )
      .join('\n') + '\n'
  )
}
```

`JSON.stringify` drops `undefined` fields, so plain messages export exactly as before plus `id`.

- [ ] **Step 5: Update** `buildRows` in `src/lib/rows.ts`

Replace the line `const first = !prev || prev.msg.mine !== msg.mine || prev.msg.name !== msg.name` with:

```ts
    const first =
      !prev || prev.msg.mine !== msg.mine || prev.msg.name !== msg.name || prev.msg.from !== msg.from || prev.msg.kind !== msg.kind
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npm test && npm run typecheck`
Expected: all pass. The existing tests still pass too, which shows old ids are unchanged.

- [ ] **Step 7: Verify in the app**

Manual: messages saved before this change still show their edit dots after reloading. Export Conversation, then Replace with that file, gives the same message count and keeps the edits applied.

---

### Task 6: WhatsApp parser

**Files:**
- Create: `src/lib/import/util.ts`, `src/lib/import/whatsapp.ts`, `src/lib/import/whatsapp.test.ts`

**Interfaces:**
- Consumes: `msgId` (Task 5).
- Produces:
  - `isRecord(v): v is Record<string, unknown>`, `oneLine(s, max): string` and `basename(path): string` (util.ts).
  - `WaEntry = { from: string | null; at: string; ts: number; text: string }`.
  - `parseWhatsApp(text, fallback: 'dmy' | 'mdy'): { entries: WaEntry[]; senders: string[]; skipped: number }`.
  - `looksLikeWhatsApp(head): boolean`, `localeOrder(locale?): 'dmy' | 'mdy'` and `chatNameFromFile(fileName): string | null`.
  - `resolveChat(fileName, senders, myNames): { name: string | null; me: string | null }`.
  - `waMessages(entries, name, me): Msg[]`.

- [ ] **Step 1: Create** `src/lib/import/util.ts`

```ts
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function oneLine(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

export const basename = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path
```

- [ ] **Step 2: Write the failing test** at `src/lib/import/whatsapp.test.ts`

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chatNameFromFile, looksLikeWhatsApp, parseWhatsApp, resolveChat, waMessages } from './whatsapp.ts'

const ANDROID = [
  '12/03/2024, 10:01 - Messages and calls are end-to-end encrypted.',
  '12/03/2024, 10:02 - Ana Ruiz: Did the export finish?',
  '12/03/2024, 10:03 - Sam: Yep',
  'loading it now',
  '13/03/2024, 09:00 - Ana Ruiz: <Media omitted>',
].join('\n')

test('Android export: system lines, senders, continuation lines, day-first dates', () => {
  const r = parseWhatsApp(ANDROID, 'mdy')
  assert.equal(r.entries.length, 4)
  assert.deepEqual(r.senders, ['Ana Ruiz', 'Sam'])
  assert.equal(r.entries[0].from, null)
  assert.equal(r.entries[2].text, 'Yep\nloading it now')
  assert.equal(r.entries[3].at, '2024-03-13T09:00:00')
  assert.equal(r.entries[1].ts, new Date(2024, 2, 12, 10, 2).getTime())
})

const IOS = '\u200e[3/4/24, 9:05:07\u202fPM] Ana: hi\r\n[3/4/24, 9:06:00\u202fPM] Me: \u200e<attached: 00000012-PHOTO.jpg>\r\n[1/2/24, 12:30 AM] Me: late'

test('iOS export: brackets, seconds, 12-hour clock, narrow spaces, ambiguous dates use the fallback', () => {
  const mdy = parseWhatsApp(IOS, 'mdy')
  assert.equal(mdy.entries[0].at, '2024-03-04T21:05:07')
  assert.equal(mdy.entries[1].text, '<attached: 00000012-PHOTO.jpg>')
  assert.equal(mdy.entries[2].at, '2024-01-02T00:30:00')
  assert.equal(parseWhatsApp(IOS, 'dmy').entries[0].at, '2024-04-03T21:05:07')
})

test('year-first dates, impossible dates and junk before the first message', () => {
  const r = parseWhatsApp('junk line\n2024-03-12 10:01 - A: x\n31/02/2024, 10:00 - A: y', 'dmy')
  assert.equal(r.entries.length, 1)
  assert.equal(r.entries[0].at, '2024-03-12T10:01:00')
  assert.equal(r.skipped, 2)
})

test('looksLikeWhatsApp and chatNameFromFile', () => {
  assert.equal(looksLikeWhatsApp(ANDROID), true)
  assert.equal(looksLikeWhatsApp('# Notes\nhello'), false)
  assert.equal(chatNameFromFile('WhatsApp Chat with Ana Ruiz.txt'), 'Ana Ruiz')
  assert.equal(chatNameFromFile('WhatsApp Chat - Goa Trip (2).txt'), 'Goa Trip')
  assert.equal(chatNameFromFile('_chat.txt'), null)
})

test('resolveChat names 1:1 chats and finds you', () => {
  assert.deepEqual(resolveChat('WhatsApp Chat with Ana Ruiz.txt', ['Ana Ruiz', 'Sam'], []), { name: 'Ana Ruiz', me: 'Sam' })
  assert.deepEqual(resolveChat('_chat.txt', ['Ana', 'Sam'], ['Sam']), { name: 'Ana', me: 'Sam' })
  assert.deepEqual(resolveChat('_chat.txt', ['Ana', 'Sam', 'Lee'], []), { name: null, me: null })
  assert.deepEqual(resolveChat('WhatsApp Chat - Goa Trip.txt', ['Ana', 'Sam', 'Lee'], ['Lee']), { name: 'Goa Trip', me: 'Lee' })
})

test('waMessages: system kind, mine, sender, and distinct stable ids for repeats', () => {
  const r = parseWhatsApp('12/03/2024, 10:02 - Ana: ok\n12/03/2024, 10:02 - Ana: ok\n12/03/2024, 10:02 - Sam: ok\n12/03/2024, 10:03 - Ana added Lee', 'dmy')
  const a = waMessages(r.entries, 'Goa Trip', 'Sam')
  const b = waMessages(r.entries, 'Goa Trip', 'Sam')
  assert.equal(new Set(a.map((m) => m.id)).size, 4)
  assert.deepEqual(a.map((m) => m.id), b.map((m) => m.id))
  assert.deepEqual(a.map((m) => [m.from, m.mine, m.kind]), [
    ['Ana', false, undefined],
    ['Ana', false, undefined],
    ['Sam', true, undefined],
    [undefined, false, 'system'],
  ])
})
```

- [ ] **Step 3: Run it to see it fail**

Run: `node --test src/lib/import/whatsapp.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 4: Implement** `src/lib/import/whatsapp.ts`

```ts
import { msgId } from '../parse.ts'
import type { Msg } from '../types.ts'

export type WaEntry = { from: string | null; at: string; ts: number; text: string }

// iOS prefixes lines and attachments with direction marks, and newer exports put narrow no-break spaces before AM/PM.
const MARKS = /^[\u200e\u200f\u202a-\u202e\u2066-\u2069]+/
const SPACES = /[\u00a0\u202f\u2007]/g
const HEADER =
  /^\[?(\d{1,4})[./-](\d{1,2})[./-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*([AaPp])\.?\s*[Mm]\.?)?(?:\]\s*|\s+[-–]\s+)([\s\S]*)$/
// shortcut: a sender name can't contain ": "; a system line containing ": " is read as a message. Upgrade if users report it.
const SENDER = /^([^:]{1,80}?): ([\s\S]*)$/

type Raw = { a: number; aLen: number; b: number; c: number; h: number; mi: number; s: number; ampm: string | undefined; body: string }

const pad = (n: number) => String(n).padStart(2, '0')

function readHeader(line: string): Raw | null {
  const m = HEADER.exec(line.replace(MARKS, '').replace(SPACES, ' '))
  if (!m) return null
  return { a: +m[1], aLen: m[1].length, b: +m[2], c: +m[3], h: +m[4], mi: +m[5], s: m[6] ? +m[6] : 0, ampm: m[7]?.toLowerCase(), body: m[8] }
}

function order(raws: readonly Raw[], fallback: 'dmy' | 'mdy'): 'ymd' | 'dmy' | 'mdy' {
  if (raws.some((r) => r.aLen === 4)) return 'ymd'
  if (raws.some((r) => r.a > 12)) return 'dmy'
  if (raws.some((r) => r.b > 12)) return 'mdy'
  return fallback
}

/** Day-first or month-first for this browser's locale; used when a chat's dates can be read either way. */
export function localeOrder(locale?: string): 'dmy' | 'mdy' {
  const parts = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(new Date(2024, 11, 31))
  return parts.findIndex((p) => p.type === 'month') < parts.findIndex((p) => p.type === 'day') ? 'mdy' : 'dmy'
}

export function looksLikeWhatsApp(head: string): boolean {
  return head
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 5)
    .some((l) => readHeader(l) !== null)
}

export function parseWhatsApp(text: string, fallback: 'dmy' | 'mdy'): { entries: WaEntry[]; senders: string[]; skipped: number } {
  const raws: Raw[] = []
  let skipped = 0
  for (const line of text.split(/\r?\n/)) {
    const r = readHeader(line)
    if (r) raws.push(r)
    else if (raws.length) raws[raws.length - 1].body += `\n${line}`
    else if (line.trim()) skipped++
  }
  const o = order(raws, fallback)
  const entries: WaEntry[] = []
  const senders: string[] = []
  for (const r of raws) {
    const [y0, mo, d] = o === 'ymd' ? [r.a, r.b, r.c] : o === 'dmy' ? [r.c, r.b, r.a] : [r.c, r.a, r.b]
    const y = y0 < 100 ? 2000 + y0 : y0
    const h = r.ampm ? (r.h % 12) + (r.ampm === 'p' ? 12 : 0) : r.h
    const date = new Date(y, mo - 1, d, h, r.mi, r.s)
    if (mo < 1 || mo > 12 || date.getDate() !== d || h > 23 || r.mi > 59 || r.s > 59) {
      skipped++
      continue
    }
    const sm = SENDER.exec(r.body)
    const from = sm ? sm[1].trim() : null
    const body = (sm ? sm[2] : r.body).replace(MARKS, '').trimEnd()
    if (from !== null && !senders.includes(from)) senders.push(from)
    entries.push({ from, at: `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(r.mi)}:${pad(r.s)}`, ts: date.getTime(), text: body })
  }
  return { entries, senders, skipped }
}

// shortcut: only English export file names are recognised; other languages fall back to asking for the name.
export function chatNameFromFile(fileName: string): string | null {
  const m = /^WhatsApp Chat (?:with|-) (.+?)(?: \(\d+\))?\.txt$/i.exec(fileName)
  return m ? m[1].trim() : null
}

/** Works out the chat name and which sender is you without asking, when the export makes that unambiguous. */
export function resolveChat(fileName: string, senders: readonly string[], myNames: readonly string[]): { name: string | null; me: string | null } {
  let name = chatNameFromFile(fileName)
  let me = senders.find((s) => myNames.includes(s)) ?? null
  if (me === null && name !== null && senders.length === 2 && senders.includes(name)) me = senders.find((s) => s !== name) ?? null
  if (name === null && me !== null && senders.length === 2) name = senders.find((s) => s !== me) ?? null
  return { name, me }
}

/** Repeats of the same sender, minute and text are numbered, so they stay separate and still dedupe on re-import. */
export function waMessages(entries: readonly WaEntry[], name: string, me: string | null): Msg[] {
  const seen = new Map<string, number>()
  return entries.map((e, seq) => {
    const key = `${e.from ?? ''}\u0000${e.ts}\u0000${e.text}`
    const n = seen.get(key) ?? 0
    seen.set(key, n + 1)
    const m: Msg = { id: msgId(name, e.ts, e.text, e.from ?? '', n), name, mine: e.from !== null && e.from === me, at: e.at, text: e.text, ts: e.ts, seq }
    if (e.from === null) m.kind = 'system'
    else m.from = e.from
    return m
  })
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `node --test src/lib/import/whatsapp.test.ts && npm run typecheck`
Expected: PASS, 6 tests, and no type errors.

---

### Task 7: Claude Code session parser

**Files:**
- Create: `src/lib/import/claudeCode.ts`, `src/lib/import/claudeCode.test.ts`

**Interfaces:**
- Consumes: `hashKey`, `parseAt` (parse.ts), `isRecord`, `oneLine`, `basename` (util.ts).
- Produces: `parseClaudeCode(lines: readonly string[]): { msgs: Msg[]; skipped: number }` and `toolLabel(name: string, input: unknown): string`. Messages use `name = 'claude:<sessionId>'`, `title = '<project> · <title>'` and `from: 'Claude'` on assistant rows.

- [ ] **Step 1: Write the failing test** at `src/lib/import/claudeCode.test.ts`

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseClaudeCode, toolLabel } from './claudeCode.ts'

const L = (o: object) => JSON.stringify(o)
const base = { sessionId: 's1', cwd: '/Users/x/code/parley', isSidechain: false }
const at = (s: number) => `2026-01-01T10:00:${String(s).padStart(2, '0')}Z`
const LINES = [
  L({ type: 'session-owner', sessionId: 's1' }),
  L({ ...base, type: 'user', uuid: 'u1', timestamp: at(0), message: { role: 'user', content: 'Fix the **preloader**' } }),
  L({
    ...base,
    type: 'assistant',
    uuid: 'a1',
    timestamp: at(5),
    message: {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Look at preloader.ts' },
        { type: 'tool_use', name: 'Read', input: { file_path: 'src/lib/preloader.ts' } },
      ],
    },
  }),
  L({ ...base, type: 'user', uuid: 'u2', timestamp: at(6), message: { role: 'user', content: [{ type: 'tool_result', content: 'file body' }] } }),
  L({ ...base, type: 'user', uuid: 'u3', isMeta: true, timestamp: at(7), message: { role: 'user', content: 'meta' } }),
  L({ ...base, type: 'user', uuid: 'u4', timestamp: at(8), message: { role: 'user', content: '<system-reminder>x</system-reminder>' } }),
  L({ ...base, type: 'user', uuid: 'u5', timestamp: at(9), message: { role: 'user', content: '<command-message>clear</command-message>\n<command-name>/clear</command-name>' } }),
  L({ ...base, type: 'assistant', uuid: 'a2', timestamp: at(10), message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } }),
  L({ ...base, type: 'assistant', uuid: 'a3', isSidechain: true, timestamp: at(11), message: { role: 'assistant', content: [{ type: 'text', text: 'subagent' }] } }),
  L({ type: 'ai-title', sessionId: 's1', aiTitle: 'Fix preloader' }),
  '{"broken',
]

test('keeps prompts, replies, thinking, tools and commands; drops meta, harness text, tool results and subagents', () => {
  const { msgs, skipped } = parseClaudeCode(LINES)
  assert.equal(skipped, 1)
  assert.deepEqual(
    msgs.map((m) => [m.kind ?? 'msg', m.mine, m.text]),
    [
      ['msg', true, 'Fix the **preloader**'],
      ['thinking', false, 'Look at preloader.ts'],
      ['tool', false, 'Read · src/lib/preloader.ts'],
      ['system', true, '/clear'],
      ['msg', false, 'Done.'],
    ],
  )
  assert.ok(msgs.every((m) => m.name === 'claude:s1' && m.title === 'parley · Fix preloader'))
  assert.equal(msgs[0].format, 'md')
  assert.equal(msgs[4].from, 'Claude')
  assert.equal(new Set(msgs.map((m) => m.id)).size, msgs.length)
})

test('ids stay the same when the title changes, so re-imports update instead of duplicating', () => {
  const withTitle = parseClaudeCode(LINES).msgs
  const without = parseClaudeCode(LINES.filter((l) => !l.includes('ai-title'))).msgs
  assert.deepEqual(without.map((m) => m.id), withTitle.map((m) => m.id))
  assert.equal(without[0].title, 'parley · Fix the **preloader**')
})

test('files without a session or messages yield nothing', () => {
  assert.deepEqual(parseClaudeCode([L({ type: 'summary', summary: 'x', leafUuid: 'y' })]).msgs, [])
})

test('toolLabel picks the most telling input', () => {
  assert.equal(toolLabel('Bash', { command: 'npm  test\n--watch', description: 'Run tests' }), 'Bash · npm test --watch')
  assert.equal(toolLabel('TodoWrite', { todos: [] }), 'TodoWrite')
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --test src/lib/import/claudeCode.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `src/lib/import/claudeCode.ts`

```ts
import { hashKey, parseAt } from '../parse.ts'
import type { Kind, Msg } from '../types.ts'
import { basename, isRecord, oneLine } from './util.ts'

type Entry = { key: string; mine: boolean; at: string; ts: number; text: string; from?: string; kind?: Kind; format?: 'md' }
type Part = Omit<Entry, 'key' | 'at' | 'ts'>

const TOOL_KEYS = ['command', 'file_path', 'path', 'pattern', 'url', 'query', 'description', 'prompt']

export function toolLabel(name: string, input: unknown): string {
  if (isRecord(input)) {
    for (const k of TOOL_KEYS) {
      const v = input[k]
      if (typeof v === 'string' && v.trim()) return `${name} · ${oneLine(v, 160)}`
    }
  }
  return name
}

const COMMAND = /<command-name>\s*([^<]+?)\s*<\/command-name>/

function toPart(b: Record<string, unknown>, user: boolean): Part | null {
  if (b.type === 'text' && typeof b.text === 'string') {
    const t = b.text.trim()
    if (!t) return null
    if (!user) return { mine: false, text: t, from: 'Claude', format: 'md' }
    const cmd = COMMAND.exec(t)
    if (cmd) return { mine: true, text: cmd[1], kind: 'system' }
    // shortcut: user text starting with "<" is treated as harness-injected (reminders, command output); a prompt that really starts with "<" is dropped.
    if (t.startsWith('<')) return null
    if (t.startsWith('[Request interrupted')) return { mine: true, text: 'Interrupted', kind: 'system' }
    return { mine: true, text: t, format: 'md' }
  }
  if (b.type === 'thinking' && typeof b.thinking === 'string' && b.thinking.trim()) {
    return { mine: false, text: b.thinking.trim(), from: 'Claude', kind: 'thinking' }
  }
  if (b.type === 'tool_use' && typeof b.name === 'string') return { mine: false, text: toolLabel(b.name, b.input), from: 'Claude', kind: 'tool' }
  return null
}

/** One Claude Code session file. Tool results are left out; the tool call row says what ran. */
export function parseClaudeCode(lines: readonly string[]): { msgs: Msg[]; skipped: number } {
  let sessionId: string | null = null
  let project: string | null = null
  let title: string | null = null
  let summary: string | null = null
  let skipped = 0
  const entries: Entry[] = []
  for (const line of lines) {
    let o: unknown
    try {
      o = JSON.parse(line)
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e
      skipped++
      continue
    }
    if (!isRecord(o)) {
      skipped++
      continue
    }
    if (typeof o.sessionId === 'string') sessionId ??= o.sessionId
    if (o.type === 'ai-title' && typeof o.aiTitle === 'string') title = o.aiTitle
    if (o.type === 'summary' && typeof o.summary === 'string') summary ??= o.summary
    if ((o.type !== 'user' && o.type !== 'assistant') || o.isSidechain === true || o.isMeta === true || !isRecord(o.message)) continue
    const at = o.timestamp
    const ts = typeof at === 'string' ? parseAt(at) : null
    if (typeof at !== 'string' || ts === null) {
      skipped++
      continue
    }
    if (typeof o.cwd === 'string') project ??= basename(o.cwd)
    const uuid = typeof o.uuid === 'string' ? o.uuid : String(ts)
    const content = o.message.content
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content.filter(isRecord) : []
    blocks.forEach((b, i) => {
      const p = toPart(b, o.type === 'user')
      if (p) entries.push({ ...p, key: `${uuid}\u0000${i}`, at, ts })
    })
  }
  if (sessionId === null || !entries.length) return { msgs: [], skipped }
  const firstPrompt = entries.find((e) => e.mine && e.kind === undefined)
  const t = title ?? summary ?? (firstPrompt ? oneLine(firstPrompt.text, 60) : 'Claude Code session')
  const name = `claude:${sessionId}`
  const display = project ? `${project} · ${t}` : t
  const msgs = entries.map((e, seq) => {
    // Keyed on the session and line uuid, not the title, so a session renamed later updates in place.
    const m: Msg = { id: hashKey(`${name}\u0000${e.key}`, e.ts, ''), name, title: display, mine: e.mine, at: e.at, text: e.text, ts: e.ts, seq }
    if (e.from !== undefined) m.from = e.from
    if (e.kind !== undefined) m.kind = e.kind
    if (e.format !== undefined) m.format = e.format
    return m
  })
  return { msgs, skipped }
}
```

TypeScript may not narrow `o` inside the `forEach` callback. If `typecheck` complains about `o.type` there, hoist `const user = o.type === 'user'` above the `forEach` and pass `user`.

- [ ] **Step 4: Run the test to see it pass**

Run: `node --test src/lib/import/claudeCode.test.ts && npm run typecheck`
Expected: PASS, 4 tests, and no type errors.

---

### Task 8: ChatGPT export parser

**Files:**
- Create: `src/lib/import/chatgpt.ts`, `src/lib/import/chatgpt.test.ts`

**Interfaces:**
- Consumes: `hashKey` (parse.ts), `isRecord`, `oneLine` (util.ts).
- Produces: `parseChatGPT(data: unknown): { msgs: Msg[]; conversations: number; skipped: number }`. Messages use `name = 'chatgpt:<conversation_id>'`, `title` = the chat title, and `from: 'ChatGPT'` on assistant rows.

- [ ] **Step 1: Write the failing test** at `src/lib/import/chatgpt.test.ts`

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseChatGPT } from './chatgpt.ts'

const node = (id: string, parent: string | null, role: string | null, content: object | null, t: number | null) => ({
  id,
  parent,
  message: role === null ? null : { author: { role }, content, create_time: t },
})

const convo = {
  title: 'Trip ideas',
  conversation_id: 'c1',
  create_time: 1700000000,
  current_node: 'n4',
  mapping: {
    root: node('root', null, null, null, null),
    n1: node('n1', 'root', 'system', { content_type: 'text', parts: [''] }, null),
    n2: node('n2', 'n1', 'user', { content_type: 'text', parts: ['Where in Goa?'] }, 1700000001),
    old: node('old', 'n2', 'assistant', { content_type: 'text', parts: ['Old branch'] }, 1700000002),
    n3: node('n3', 'n2', 'assistant', { content_type: 'thoughts', thoughts: [{ summary: 's', content: 'Thinking about beaches' }] }, 1700000003),
    n4: node('n4', 'n3', 'assistant', { content_type: 'text', parts: ['**Palolem** is calm.'] }, 1700000004),
  },
}

test('follows the visible branch, keeps thinking, skips system rows and junk', () => {
  const r = parseChatGPT([convo, 'junk'])
  assert.equal(r.conversations, 1)
  assert.equal(r.skipped, 1)
  assert.deepEqual(
    r.msgs.map((m) => [m.kind ?? 'msg', m.mine, m.text]),
    [
      ['msg', true, 'Where in Goa?'],
      ['thinking', false, 'Thinking about beaches'],
      ['msg', false, '**Palolem** is calm.'],
    ],
  )
  assert.ok(r.msgs.every((m) => m.name === 'chatgpt:c1' && m.title === 'Trip ideas'))
  assert.equal(r.msgs[0].at, new Date(1700000001000).toISOString())
  assert.equal(r.msgs[2].format, 'md')
  assert.equal(r.msgs[2].from, 'ChatGPT')
})

test('images become placeholders; a missing title gets a default', () => {
  const c = {
    conversation_id: 'c2',
    current_node: 'a',
    mapping: { a: node('a', null, 'user', { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer' }, 'What is this?'] }, 1) },
  }
  const r = parseChatGPT([c])
  assert.equal(r.msgs[0].text, '[image]\nWhat is this?')
  assert.equal(r.msgs[0].title, 'Untitled chat')
})

test('a file that is not a list counts as one skipped item', () => {
  assert.deepEqual(parseChatGPT({ a: 1 }), { msgs: [], conversations: 0, skipped: 1 })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --test src/lib/import/chatgpt.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `src/lib/import/chatgpt.ts`

```ts
import { hashKey } from '../parse.ts'
import type { Kind, Msg } from '../types.ts'
import { isRecord, oneLine } from './util.ts'

type Part = { mine: boolean; text: string; from?: string; kind?: Kind; format?: 'md' }

function partsText(parts: unknown): string {
  if (!Array.isArray(parts)) return ''
  return parts
    .map((p) => (typeof p === 'string' ? p : isRecord(p) ? (p.content_type === 'image_asset_pointer' ? '[image]' : '[attachment]') : ''))
    .filter(Boolean)
    .join('\n')
    .trim()
}

function toPart(m: Record<string, unknown>): Part | null {
  const author = isRecord(m.author) ? m.author : {}
  const meta = isRecord(m.metadata) ? m.metadata : {}
  if (meta.is_visually_hidden_from_conversation === true) return null
  const content = isRecord(m.content) ? m.content : {}
  const type = content.content_type
  const isText = type === 'text' || type === 'multimodal_text'
  if (author.role === 'user') {
    const t = isText ? partsText(content.parts) : ''
    return t ? { mine: true, text: t, format: 'md' } : null
  }
  if (author.role === 'assistant') {
    if (isText) {
      const t = partsText(content.parts)
      return t ? { mine: false, text: t, from: 'ChatGPT', format: 'md' } : null
    }
    if (type === 'code' && typeof content.text === 'string' && content.text.trim()) {
      return { mine: false, text: oneLine(content.text, 160), from: 'ChatGPT', kind: 'tool' }
    }
    if (type === 'thoughts' && Array.isArray(content.thoughts)) {
      const t = content.thoughts
        .filter(isRecord)
        .map((x) => (typeof x.content === 'string' ? x.content : ''))
        .filter(Boolean)
        .join('\n\n')
      return t ? { mine: false, text: t, from: 'ChatGPT', kind: 'thinking' } : null
    }
    return null
  }
  if (author.role === 'tool') {
    const name = typeof author.name === 'string' ? author.name : 'tool'
    const t = partsText(content.parts) || (typeof content.text === 'string' ? content.text : '')
    return { mine: false, text: t ? `${name} · ${oneLine(t, 160)}` : name, from: 'ChatGPT', kind: 'tool' }
  }
  return null
}

/** The visible thread: from current_node up to the root. Edited prompts leave other branches in mapping, which ChatGPT hides too. */
function visibleBranch(mapping: Record<string, unknown>, leaf: string | null): [string, Record<string, unknown>][] {
  const out: [string, Record<string, unknown>][] = []
  const seen = new Set<string>()
  // shortcut: without current_node, the last node in the mapping is taken as the leaf.
  let id: string | null = leaf ?? Object.keys(mapping).at(-1) ?? null
  while (id !== null && !seen.has(id)) {
    seen.add(id)
    const n = mapping[id]
    if (!isRecord(n)) break
    if (isRecord(n.message)) out.push([id, n.message])
    id = typeof n.parent === 'string' ? n.parent : null
  }
  return out.reverse()
}

export function parseChatGPT(data: unknown): { msgs: Msg[]; conversations: number; skipped: number } {
  if (!Array.isArray(data)) return { msgs: [], conversations: 0, skipped: 1 }
  const msgs: Msg[] = []
  let conversations = 0
  let skipped = 0
  for (const c of data) {
    const id = isRecord(c) ? (typeof c.conversation_id === 'string' ? c.conversation_id : typeof c.id === 'string' ? c.id : null) : null
    if (!isRecord(c) || !isRecord(c.mapping) || id === null) {
      skipped++
      continue
    }
    const name = `chatgpt:${id}`
    const title = typeof c.title === 'string' && c.title.trim() ? c.title.trim() : 'Untitled chat'
    const fallback = typeof c.create_time === 'number' ? c.create_time : null
    let added = 0
    for (const [nodeId, message] of visibleBranch(c.mapping, typeof c.current_node === 'string' ? c.current_node : null)) {
      const p = toPart(message)
      const sec = typeof message.create_time === 'number' ? message.create_time : fallback
      if (!p || sec === null) continue
      const ts = Math.round(sec * 1000)
      const m: Msg = { id: hashKey(`${name}\u0000${nodeId}`, ts, ''), name, title, mine: p.mine, at: new Date(ts).toISOString(), text: p.text, ts, seq: msgs.length }
      if (p.from !== undefined) m.from = p.from
      if (p.kind !== undefined) m.kind = p.kind
      if (p.format !== undefined) m.format = p.format
      msgs.push(m)
      added++
    }
    if (added) conversations++
  }
  return { msgs, conversations, skipped }
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `node --test src/lib/import/chatgpt.test.ts && npm run typecheck`
Expected: PASS, 3 tests, and no type errors.

---

### Task 9: Import pipeline: detection, documents store, WhatsApp sheet, folder import, format help

**Files:**
- Create: `src/lib/import/detect.ts`, `src/lib/import/detect.test.ts`, `src/lib/import/read.ts`, `src/lib/docs.ts`, `src/lib/docs.test.ts`, `src/components/WhatsAppSheet/WhatsAppSheet.tsx`, `src/components/FormatsHelp/FormatsHelp.tsx`, `src/components/FormatsHelp/FormatsHelp.module.css`
- Modify: `src/lib/db.ts`, `src/App.tsx`, `src/components/DropZone/DropZone.tsx`, `src/components/FilePicker/FilePicker.tsx`

**Interfaces:**
- Consumes: the parsers from Tasks 6–8, `useSettings` (Task 1), `Dialog`/`Button` (Task 2), menus (Task 3).
- Produces:
  - `Format = 'parley' | 'claude-code' | 'chatgpt' | 'whatsapp' | 'markdown'` and `detectFormat(fileName, head): Format | null`.
  - `readChatFile(file, format, ctx): AsyncGenerator<Chunk>`, with `ReadCtx`, `WaQuestion`, `WaAnswer` and `Chunk`.
  - `Doc = { id; name; text; added }`, `toDoc(name, text, added?)`, `docTitle(doc)` and `wordCount(text)`.
  - db: `loadAll()` now also returns `docs`, plus `putDocs(docs)`, `deleteDoc(id)`, `clearChats()`, and `clearAll()` (now also clears docs).
  - App state `docs`, `setDocs` and `waAsk`.
  - `<WhatsAppSheet question onDone />`, `<FormatsList />` and `<FormatsDialog onClose />`.

- [ ] **Step 1: Write the failing tests**

`src/lib/import/detect.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectFormat } from './detect.ts'

test('detectFormat picks a parser from the name and the first bytes', () => {
  assert.equal(detectFormat('notes.md', ''), 'markdown')
  assert.equal(detectFormat('README.MARKDOWN', ''), 'markdown')
  assert.equal(detectFormat('WhatsApp Chat with Ana.txt', '12/03/2024, 10:02 - Ana: hi\n'), 'whatsapp')
  assert.equal(detectFormat('readme.txt', 'hello'), null)
  assert.equal(detectFormat('conversations.json', '[{"title":"x","mapping":{}}]'), 'chatgpt')
  assert.equal(detectFormat('other.json', '{"a":1}'), null)
  assert.equal(detectFormat('s.jsonl', '{"type":"summary","summary":"x","leafUuid":"y"}\n'), 'claude-code')
  assert.equal(detectFormat('s.jsonl', '{"parentUuid":null,"isSidechain":false,"sessionId":"s","type":"user"'), 'claude-code')
  assert.equal(detectFormat('chat.jsonl', '{"name":"Ana","at":"2024-03-01","text":"hi"}\n'), 'parley')
  assert.equal(detectFormat('chat.jsonl', '{"id":"a.b","name":"Ana","at":"2024-03-01","text":"hi"}\n'), 'parley')
  assert.equal(detectFormat('photo.png', ''), null)
})
```

`src/lib/docs.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { docTitle, toDoc, wordCount } from './docs.ts'

test('docTitle prefers the first # heading, else the file name', () => {
  assert.equal(docTitle(toDoc('plan.md', 'intro\n# Launch plan #\ntext')), 'Launch plan')
  assert.equal(docTitle(toDoc('plan.md', 'no heading')), 'plan')
})

test('toDoc ids are stable per name and content', () => {
  assert.equal(toDoc('a.md', 'x', 1).id, toDoc('a.md', 'x', 2).id)
  assert.notEqual(toDoc('a.md', 'x').id, toDoc('a.md', 'y').id)
})

test('wordCount counts words in any script', () => {
  assert.equal(wordCount("It's a **big** día — 2 tests"), 6)
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement** `src/lib/import/detect.ts`

```ts
import { looksLikeWhatsApp } from './whatsapp.ts'

export type Format = 'parley' | 'claude-code' | 'chatgpt' | 'whatsapp' | 'markdown'

// Claude Code lines start with one of these keys; Parley lines start with id or name. The first line can be
// cut off at 64 KB, so this looks at its start instead of parsing it.
const CLAUDE_FIRST_KEY = /^\{\s*"(?:type|parentUuid|sessionId|leafUuid|isSidechain|uuid)"/

export function detectFormat(fileName: string, head: string): Format | null {
  switch (fileName.toLowerCase().split('.').pop()) {
    case 'md':
    case 'markdown':
      return 'markdown'
    case 'txt':
      return looksLikeWhatsApp(head) ? 'whatsapp' : null
    case 'json':
      return /^\s*\[/.test(head) && head.includes('"mapping"') ? 'chatgpt' : null
    case 'jsonl':
    case 'ndjson': {
      const first = head.split('\n').find((l) => l.trim()) ?? ''
      return CLAUDE_FIRST_KEY.test(first.trim()) ? 'claude-code' : 'parley'
    }
    default:
      return null
  }
}
```

- [ ] **Step 4: Implement** `src/lib/docs.ts`

```ts
import { hashKey } from './parse.ts'

export type Doc = { id: string; name: string; text: string; added: number }

export const toDoc = (name: string, text: string, added = Date.now()): Doc => ({ id: hashKey(`doc\u0000${name}`, 0, text), name, text, added })

// shortcut: a "# " line inside a fenced code block can be taken as the title; parse with the markdown lexer if that bites.
const H1 = /^#\s+(.+?)\s*#*\s*$/m

export const docTitle = (d: Doc) => H1.exec(d.text)?.[1] ?? d.name.replace(/\.(md|markdown)$/i, '')

export const wordCount = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 6: Implement** `src/lib/import/read.ts`

```ts
import { lineChunks, parseLine } from '../parse.ts'
import type { Msg } from '../types.ts'
import { parseChatGPT } from './chatgpt.ts'
import { parseClaudeCode } from './claudeCode.ts'
import type { Format } from './detect.ts'
import { parseWhatsApp, resolveChat, waMessages } from './whatsapp.ts'

export type WaQuestion = { fileName: string; name: string | null; me: string | null; senders: string[] }
export type WaAnswer = { name: string; me: string | null }
export type ReadCtx = {
  myNames: () => readonly string[]
  dateOrder: 'dmy' | 'mdy'
  askWhatsApp: (q: WaQuestion) => Promise<WaAnswer | null>
}
export type Chunk = { msgs: Msg[]; lines: number; skipped: number }

/** Parley files stream in batches; the other formats are read whole and arrive as one chunk. */
export async function* readChatFile(file: File, format: Exclude<Format, 'markdown'>, ctx: ReadCtx): AsyncGenerator<Chunk> {
  if (format === 'parley') {
    let seq = 0
    for await (const lines of lineChunks(file.stream())) {
      const msgs: Msg[] = []
      let skipped = 0
      for (const line of lines) {
        const m = parseLine(line, seq++)
        if (m) msgs.push(m)
        else skipped++
      }
      yield { msgs, lines: lines.length, skipped }
    }
    return
  }
  if (format === 'claude-code') {
    const all: string[] = []
    for await (const lines of lineChunks(file.stream())) for (const l of lines) all.push(l)
    const r = parseClaudeCode(all)
    yield { msgs: r.msgs, lines: all.length, skipped: r.skipped }
    return
  }
  if (format === 'chatgpt') {
    let data: unknown
    try {
      data = JSON.parse(await file.text())
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e
      yield { msgs: [], lines: 0, skipped: 1 }
      return
    }
    const r = parseChatGPT(data)
    yield { msgs: r.msgs, lines: r.conversations, skipped: r.skipped }
    return
  }
  const wa = parseWhatsApp(await file.text(), ctx.dateOrder)
  let { name, me } = resolveChat(file.name, wa.senders, ctx.myNames())
  if (name === null || (me === null && wa.senders.length > 0)) {
    const answer = await ctx.askWhatsApp({ fileName: file.name, name, me, senders: wa.senders })
    if (!answer) return
    name = answer.name
    me = answer.me
  }
  yield { msgs: waMessages(wa.entries, name, me), lines: wa.entries.length, skipped: wa.skipped }
}
```

- [ ] **Step 7: Add the documents store** in `src/lib/db.ts`

1. Add `import type { Doc } from './docs.ts'` and `const DOCS = 'docs'`.
2. In `open()`, change `indexedDB.open('chats-viewer', 2)` to `indexedDB.open('chats-viewer', 3)`, and replace the body of `r.onupgradeneeded` with:

```ts
      const db = r.result
      if (e.oldVersion < 1) {
        db.createObjectStore(MESSAGES, { keyPath: 'id' })
        db.createObjectStore(OVERRIDES, { keyPath: 'id' })
        db.createObjectStore(DRAFTS, { keyPath: 'name' })
      } else if (e.oldVersion < 2 && r.transaction) {
        migrateToV2(r.transaction)
      }
      if (e.oldVersion < 3) db.createObjectStore(DOCS, { keyPath: 'id' })
```

3. In `loadAll()`, add `DOCS` to the transaction's store list, add `req(tx.objectStore(DOCS).getAll() as IDBRequest<Doc[]>)` to the `Promise.all`, destructure it as `docs`, and return `docs` with the rest.
4. Add:

```ts
export async function putDocs(docs: readonly Doc[]): Promise<void> {
  const db = await open()
  const tx = db.transaction(DOCS, 'readwrite')
  for (const d of docs) tx.objectStore(DOCS).put(d)
  await done(tx)
}

export async function deleteDoc(id: string): Promise<void> {
  const db = await open()
  const tx = db.transaction(DOCS, 'readwrite')
  tx.objectStore(DOCS).delete(id)
  await done(tx)
}

/** Replace starts chats over but keeps documents. */
export async function clearChats(): Promise<void> {
  const db = await open()
  const tx = db.transaction([MESSAGES, OVERRIDES, DRAFTS], 'readwrite')
  for (const name of [MESSAGES, OVERRIDES, DRAFTS]) tx.objectStore(name).clear()
  await done(tx)
}
```

5. Change `clearAll()` to use `[MESSAGES, OVERRIDES, DRAFTS, DOCS]` in both places.

- [ ] **Step 8: Create** `src/components/WhatsAppSheet/WhatsAppSheet.tsx`

```tsx
import { useRef, useState } from 'react'
import type { WaAnswer, WaQuestion } from '../../lib/import/read.ts'
import { Button } from '../Controls/Controls'
import { Dialog } from '../Dialog/Dialog'
import sheet from '../Dialog/Dialog.module.css'

export function WhatsAppSheet({ question, onDone }: { question: WaQuestion; onDone: (a: WaAnswer | null) => void }) {
  const [name, setName] = useState(question.name ?? question.senders.find((s) => s !== question.me) ?? '')
  const [me, setMe] = useState(question.me ?? '')
  // Submitting closes the dialog, which fires onClose too; only the first outcome counts.
  const answered = useRef(false)
  const finish = (a: WaAnswer | null) => {
    if (answered.current) return
    answered.current = true
    onDone(a)
  }
  return (
    <Dialog label="Import WhatsApp chat" onClose={() => finish(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          finish({ name: name.trim(), me: me || null })
          e.currentTarget.closest('dialog')?.close()
        }}
      >
        <h2 className={sheet.title}>Import “{question.fileName}”</h2>
        <p className={sheet.sub}>WhatsApp exports don’t say what the chat is called or which messages are yours.</p>
        <label className={sheet.field}>
          Conversation name
          <input className={sheet.input} required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={sheet.field}>
          You are
          <select className={sheet.input} value={me} onChange={(e) => setMe(e.target.value)}>
            <option value="">None of these</option>
            {question.senders.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <p className={sheet.note}>Your choice is remembered in Settings → Import.</p>
        <div className={sheet.actions}>
          <Button size="large" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
            Skip File
          </Button>
          <Button size="large" variant="primary" type="submit" disabled={!name.trim()}>
            Import
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
```

- [ ] **Step 9: Create** `src/components/FormatsHelp/FormatsHelp.tsx`

```tsx
import { Button } from '../Controls/Controls'
import { Dialog } from '../Dialog/Dialog'
import sheet from '../Dialog/Dialog.module.css'
import styles from './FormatsHelp.module.css'

export function FormatsList() {
  return (
    <dl className={styles.list}>
      <dt>WhatsApp</dt>
      <dd>
        In the chat, choose Export Chat → Without Media, then drop the <code>.txt</code>. On iPhone, unzip the export first.
      </dd>
      <dt>ChatGPT</dt>
      <dd>
        Settings → Data controls → Export data. Unzip the download and drop <code>conversations.json</code>.
      </dd>
      <dt>Claude Code</dt>
      <dd>
        File → Import Claude Code Folder…, then choose <code>~/.claude/projects</code>. Press ⇧⌘. in the picker to show hidden folders.
      </dd>
      <dt>Markdown</dt>
      <dd>
        Any <code>.md</code> file opens in Docs.
      </dd>
      <dt>Parley</dt>
      <dd>
        <code>.jsonl</code> with one message per line: <code>{'{ name, mine, at, text }'}</code>.
      </dd>
    </dl>
  )
}

export function FormatsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog label="Supported formats" onClose={onClose}>
      <h2 className={sheet.title}>Supported formats</h2>
      <p className={sheet.sub}>Files are read on this device and never uploaded.</p>
      <FormatsList />
      <div className={sheet.actions}>
        <Button size="large" variant="primary" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
          OK
        </Button>
      </div>
    </Dialog>
  )
}
```

`src/components/FormatsHelp/FormatsHelp.module.css`:

```css
.list {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 8px 14px;
  margin: 0;
  text-align: left;
  font-size: 12px;
}

.list dt {
  font-weight: 600;
}

.list dd {
  margin: 0;
  color: var(--secondary);
}

.list code {
  font-family: var(--mono);
  font-size: 11px;
}
```

- [ ] **Step 10: Update DropZone and FilePicker**

In `src/components/FilePicker/FilePicker.tsx`, change `CHAT_ACCEPT` to `'.jsonl,.ndjson,.json,.txt,.md,.markdown'`.

In `src/components/DropZone/DropZone.tsx`:
1. Add `import { FormatsList } from '../FormatsHelp/FormatsHelp'` and `import { CHAT_ACCEPT } from '../FilePicker/FilePicker'`.
2. Change the title to `Drop chats or documents here`.
3. Replace the `<p className={styles.sub}>…</p>` element with:

```tsx
        <p className={styles.sub}>Everything is read on this device and never uploaded.</p>
        <div className={styles.formats}>
          <FormatsList />
        </div>
```

4. Change the input's `accept` to `{CHAT_ACCEPT}`.
5. In `DropZone.module.css`, change `.zone`'s `max-width: 440px;` to `max-width: 520px;`, and add:

```css
.formats {
  width: 100%;
  margin: 0 0 20px;
}
```

- [ ] **Step 11: Rewrite the import in App**

In `src/App.tsx`:

1. Imports:

```ts
import { FormatsDialog } from './components/FormatsHelp/FormatsHelp'
import { WhatsAppSheet } from './components/WhatsAppSheet/WhatsAppSheet'
import { toDoc, type Doc } from './lib/docs.ts'
import { detectFormat } from './lib/import/detect.ts'
import { readChatFile, type ReadCtx, type WaAnswer, type WaQuestion } from './lib/import/read.ts'
import { localeOrder } from './lib/import/whatsapp.ts'
```

Remove `lineChunks` and `parseLine` from the `./lib/parse.ts` import (keep `toJsonl`).

2. State, next to the others:

```ts
  const [docs, setDocs] = useState<Doc[]>([])
  const [waAsk, setWaAsk] = useState<{ q: WaQuestion; resolve: (a: WaAnswer | null) => void } | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const folderRef = useRef<HTMLInputElement>(null)
```

3. In `reload`, add `setDocs(saved.docs)`.
4. Replace `resetState` with two functions:

```ts
  const resetChats = () => {
    byId.current = new Map()
    setByContact(new Map())
    setOverrides(new Map())
    setDrafts(new Map())
  }
  const resetAll = () => {
    resetChats()
    setDocs([])
  }
```

In `deleteAll`'s `onConfirm`, call `resetAll()` instead of `resetState()`. Change its body text to say `…your edits, drafts and documents from this browser…`. Change `deleteItem.disabled` and the Settings `onDeleteAll` condition from `!byContact.size` / `byContact.size` to `!(byContact.size || docs.length)` / `byContact.size || docs.length`.

5. Replace the whole `importFiles` function with:

```ts
  /** "merge" adds to what's saved (duplicates collapse onto the same id); "replace" starts chats from empty. */
  const importFiles = async (files: File[], mode: 'merge' | 'replace' = 'merge') => {
    if (!files.length || progress) return
    const p: Progress = { file: '', lines: 0, skipped: 0 }
    const fresh: Msg[] = []
    const newDocs: Doc[] = []
    const unknown: string[] = []
    const order = useSettings.getState().dateOrder
    const ctx: ReadCtx = {
      myNames: () => useSettings.getState().myNames,
      dateOrder: order === 'auto' ? localeOrder() : order,
      askWhatsApp: (q) => new Promise((resolve) => setWaAsk({ q, resolve })),
    }
    let failed = false
    setNotice(null)
    setProgress({ ...p })
    try {
      if (mode === 'replace') {
        await db.clearChats()
        resetChats()
      }
      for (const file of files) {
        p.file = file.name
        setProgress({ ...p })
        const format = detectFormat(file.name, await file.slice(0, 65536).text())
        if (format === null) {
          unknown.push(file.name)
          continue
        }
        if (format === 'markdown') {
          const d = toDoc(file.name, await file.text())
          await db.putDocs([d])
          newDocs.push(d)
          continue
        }
        let batch: Msg[] = []
        const flush = async () => {
          await db.putMessages(batch)
          for (const m of batch) fresh.push(m)
          batch = []
        }
        for await (const chunk of readChatFile(file, format, ctx)) {
          p.lines += chunk.lines
          p.skipped += chunk.skipped
          for (const m of chunk.msgs) {
            batch.push(m)
            if (batch.length >= BATCH) await flush()
          }
          setProgress({ ...p })
        }
        await flush()
      }
    } catch (e) {
      failed = true
      fail(e)
    } finally {
      // Whatever reached IndexedDB before a failure is still shown.
      let added = 0
      for (const m of fresh) {
        if (!byId.current.has(m.id)) added++
        byId.current.set(m.id, m)
      }
      setByContact(groupByContact(byId.current.values()))
      if (newDocs.length) setDocs((prev) => [...prev.filter((d) => !newDocs.some((n) => n.id === d.id)), ...newDocs])
      setProgress(null)
      if (!failed) {
        const dupes = fresh.length - added
        const what = [added || !newDocs.length ? plural(added, 'new message') : '', newDocs.length ? plural(newDocs.length, 'document') : '']
          .filter(Boolean)
          .join(' and ')
        setNotice({
          title: mode === 'replace' ? 'Replaced with new files' : 'Import finished',
          body:
            `${what} from ${plural(files.length, 'file')}, sorted by date and time.` +
            (dupes ? ` ${plural(dupes, 'duplicate')} already here.` : '') +
            (p.skipped ? ` ${plural(p.skipped, 'unreadable item')} skipped.` : '') +
            (unknown.length ? ` Not recognised: ${unknown.slice(0, 3).join(', ')}${unknown.length > 3 ? '…' : ''}.` : ''),
          error: added === 0 && newDocs.length === 0 && unknown.length > 0,
        })
      }
    }
  }
```

6. In the progress sheet JSX, change `lines read` to `items read`.
7. In the replace confirm body, change `…your edits and drafts…` to `…your edits and drafts (documents are kept)…`.
8. In `fileItems`, after `Add Files…`, add `{ label: 'Import Claude Code Folder…', run: () => folderRef.current?.click() }`.
9. Add a Help menu as the last entry of `menus`: `{ label: 'Help', title: 'Help', items: [{ label: 'Supported Formats…', run: () => setHelpOpen(true) }] }`.
10. In the JSX next to the other `FilePicker`s, add:

```tsx
      <FilePicker pickRef={folderRef} directory onFiles={(files) => void importFiles(files.filter((f) => /\.jsonl$/i.test(f.name)))} />
```

11. Next to the other dialogs, add:

```tsx
      {waAsk && (
        <WhatsAppSheet
          question={waAsk.q}
          onDone={(a) => {
            const names = useSettings.getState().myNames
            if (a?.me && !names.includes(a.me)) update({ myNames: [...names, a.me] })
            waAsk.resolve(a)
            setWaAsk(null)
          }}
        />
      )}
      {helpOpen && <FormatsDialog onClose={() => setHelpOpen(false)} />}
```

- [ ] **Step 12: Verify**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, no errors.

Manual, with real files. Make fixtures in the scratchpad and never commit personal exports:
- A WhatsApp Android export named `WhatsApp Chat with X.txt` imports without asking.
- An iOS `_chat.txt` from a group asks for the name and who you are, and a second import of the same file asks nothing and adds 0 new messages.
- File → Import Claude Code Folder… on `~/.claude/projects/<one project>` imports sessions.
- A ChatGPT `conversations.json` imports.
- A `.md` file reports "1 document". It isn't visible yet; that's Task 12.
- A `.png` reports "Not recognised: x.png".
- Replace keeps documents, and Delete All Data removes them.
- An existing archive opened after upgrading still loads: IndexedDB v2 → v3.

---

### Task 10: Conversations: titles, AI section, groups, system, tool and thinking rows

**Files:**
- Create: `src/lib/convo.ts`, `src/lib/convo.test.ts`
- Modify: `src/lib/search.ts`, `src/lib/search.test.ts`, `src/components/Sidebar/Sidebar.tsx`, `src/components/SearchResults/SearchResults.tsx`, `src/components/Thread/Thread.tsx`, `src/components/Thread/Thread.module.css`, `src/App.tsx`, `src/App.module.css`

**Interfaces:**
- Consumes: `Msg` fields (Task 5), `useSettings` (`section`, `showTools`, `showThinking`), and `Segmented` (Task 2).
- Produces:
  - `isAi(name)`, `convoTitle(msgs, name)` and `authorOf(m, title)`.
  - `Contact = { name; title; msgs }`.
  - `search()` now takes contacts with `title`, and `Hit` gains `title`.
  - Thread takes a `title` prop.
  - App gains `currentTitle`, and `thread` is filtered by the tool and thinking settings.

- [ ] **Step 1: Write the failing tests**

`src/lib/convo.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { authorOf, convoTitle, isAi } from './convo.ts'
import type { Msg } from './types.ts'

const m = (over: Partial<Msg>): Msg => ({ id: '1', name: 'Ana', mine: false, at: '', text: '', ts: 0, seq: 0, ...over })

test('isAi recognises importer keys only', () => {
  assert.equal(isAi('claude:abc'), true)
  assert.equal(isAi('chatgpt:abc'), true)
  assert.equal(isAi('Ana'), false)
})

test('convoTitle uses the newest title, else the name', () => {
  assert.equal(convoTitle([m({ title: 'Old' }), m({ title: 'New' })], 'claude:s'), 'New')
  assert.equal(convoTitle([m({})], 'Ana'), 'Ana')
  assert.equal(convoTitle([], 'Ana'), 'Ana')
})

test('authorOf prefers the sender, then You or the conversation', () => {
  assert.equal(authorOf(m({ from: 'Sam' }), 'Goa'), 'Sam')
  assert.equal(authorOf(m({ mine: true }), 'Goa'), 'You')
  assert.equal(authorOf(m({}), 'Ana'), 'Ana')
})
```

Replace the body of the test in `src/lib/search.test.ts` and add a second test:

```ts
test('search matches edited text, contact names, newest first', () => {
  const contacts = [
    { name: 'Ana', title: 'Ana', msgs: [m('1', 'Ana', 'Pizza tonight?', 1), m('2', 'Ana', 'pizza again', 2), m('3', 'Ana', 'old', 3)] },
    { name: 'Pizza Place', title: 'Pizza Place', msgs: [m('4', 'Pizza Place', 'order ready', 4)] },
    { name: 'Bo', title: 'Bo', msgs: [m('5', 'Bo', 'nothing', 5)] },
  ]
  const { hits, total } = search(contacts, 'PIZZA', new Map([['3', 'more pizza']]))
  assert.equal(total, 3)
  assert.deepEqual(hits.map((h) => [h.name, h.msgs.map((x) => x.id)]), [
    ['Ana', ['3', '2', '1']],
    ['Pizza Place', []],
  ])
})

test('search matches readable titles of AI chats', () => {
  const { hits } = search([{ name: 'claude:s1', title: 'parley · Fix preloader', msgs: [m('9', 'claude:s1', 'x', 1)] }], 'preloader', new Map())
  assert.deepEqual(hits.map((h) => [h.name, h.title]), [['claude:s1', 'parley · Fix preloader']])
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test`
Expected: FAIL. `convo.ts` is missing, and `h.title` is undefined.

- [ ] **Step 3: Implement** `src/lib/convo.ts`

```ts
import type { Msg } from './types.ts'

const AI_PREFIXES = ['claude:', 'chatgpt:']

/** AI importers key conversations as `<source>:<id>`; Parley and WhatsApp key them by person or group name. */
export const isAi = (name: string) => AI_PREFIXES.some((p) => name.startsWith(p))

/** The newest message's title wins, so a renamed AI chat shows its latest title. */
export const convoTitle = (msgs: readonly Msg[], name: string) => msgs.at(-1)?.title ?? name

/** Who wrote a message, for labels and redaction. */
export const authorOf = (m: Msg, title: string) => m.from ?? (m.mine ? 'You' : title)
```

- [ ] **Step 4: Update** `src/lib/search.ts`

Change `Hit` to `export type Hit = { name: string; title: string; msgs: Msg[] }`. Change the `contacts` parameter type to `readonly { name: string; title: string; msgs: readonly Msg[] }[]`. Replace the last line inside the loop with:

```ts
    if (msgs.length || c.title.toLowerCase().includes(needle)) hits.push({ name: c.name, title: c.title, msgs })
```

and update the doc comment to say "a conversation whose title matches".

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 6: Show titles and sender previews in the Sidebar**

In `src/components/Sidebar/Sidebar.tsx`:
1. `export type Contact = { name: string; title: string; msgs: readonly Msg[] }`.
2. In `ContactRow`, after `const text = …`, add:

```ts
  const prefix = last.mine ? 'You: ' : last.from && last.from !== c.title && last.kind === undefined ? `${last.from}: ` : ''
```

Then use `initials(c.title)` for the avatar and `{c.title}` for the name, and replace `{last.mine && 'You: '}` with `{prefix}`.
3. Add a prop for the empty message. Change the component signature to `export function Sidebar({ contacts, current, overrides, onSelect, empty }: RowProps & { empty: string })` and use `{empty}` in the empty `<p>`.

In `src/components/SearchResults/SearchResults.tsx`, change `<Highlight text={h.name} …/>` to `<Highlight text={h.title} query={query} />`.

- [ ] **Step 7: Render system, tool and thinking rows in Thread**

In `src/components/Thread/Thread.tsx`:
1. Add `title: string` to both `Props` and `RowProps`. In `Thread(...)` destructure `title` and pass it in `rowProps`. Use it for `aria-label={`Conversation with ${title}`}` and for the draft placeholder and `aria-label` (`Draft to ${title}`).
2. In `ThreadRow`, destructure `title`. Directly after `const m = r.msg`, add:

```tsx
  if (m.kind === 'system') {
    return (
      <div style={style} {...ariaAttributes} className={styles.systemRow}>
        <span className={styles.system}>{m.text}</span>
      </div>
    )
  }
```

3. After `const text = edited ?? m.text`, add `const editable = m.kind === undefined`.
4. Replace the author line with:

```tsx
      {r.first && m.kind !== 'tool' && <div className={styles.author}>{m.mine ? 'You' : (m.from ?? title)}</div>}
```

5. Replace the bubble's opening `<div …>` with:

```tsx
      <div
        className={cx(
          styles.bubble,
          m.kind === 'tool' && styles.tool,
          m.kind === 'thinking' && styles.thinking,
          m.format === 'md' && styles.wide,
          focusId === m.id && styles.focused,
          editingId === m.id && styles.editing,
        )}
        onDoubleClick={editable ? () => setEditingId(m.id) : undefined}
        title={editable ? 'Double-click to edit' : undefined}
      >
```

6. Replace `<Linkified text={text} />` (the non-editing branch) with:

```tsx
          m.kind === 'tool' ? (
            <span className={styles.toolText} title={text}>
              {text}
            </span>
          ) : (
            <Linkified text={text} />
          )
```

Append to `src/components/Thread/Thread.module.css`:

```css
.systemRow {
  display: flex;
  justify-content: center;
  padding: 6px 18px;
}

.system {
  max-width: 80%;
  font-size: 11px;
  color: var(--secondary);
  text-align: center;
}

.wide {
  max-width: min(720px, 86%);
}

.tool,
.thinking {
  background: none;
  color: var(--secondary);
  box-shadow: inset 0 0 0 0.5px var(--separator);
}

.tool {
  max-width: min(720px, 86%);
  padding: 3px 10px;
  border-radius: 8px;
  font-family: var(--mono);
  font-size: 11.5px;
}

.toolText {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.thinking {
  font-style: italic;
  font-size: calc(12.5px * var(--text-scale, 1));
}

.last .bubble.tool::before,
.last .bubble.tool::after,
.last .bubble.thinking::before,
.last .bubble.thinking::after {
  display: none;
}
```

- [ ] **Step 8: Add sections, titles and filters in App**

In `src/App.tsx`:

1. Imports: `import { Segmented } from './components/Controls/Controls'`, `import { convoTitle, isAi } from './lib/convo.ts'`, and `import type { Section } from './lib/prefs.ts'`.
2. At module level, below `BATCH`:

```ts
const SECTIONS: { value: Section; label: string }[] = [
  { value: 'messages', label: 'Messages' },
  { value: 'ai', label: 'AI Chats' },
]
```

3. In the component, next to the other settings reads:

```ts
  const section = useSettings((s) => s.section)
  const showTools = useSettings((s) => s.showTools)
  const showThinking = useSettings((s) => s.showThinking)
```

4. Replace the `contacts` memo with:

```ts
  const contacts = useMemo(() => {
    const f = contactFilter.trim().toLowerCase()
    const out: Contact[] = []
    for (const [name, all] of byContact) {
      if (isAi(name) !== (section === 'ai')) continue
      const title = convoTitle(all, name)
      if (f && !title.toLowerCase().includes(f)) continue
      const msgs = inRange(all, lo, hi)
      if (msgs.length) out.push({ name, title, msgs })
    }
    return out.sort((a, b) => b.msgs[b.msgs.length - 1].ts - a.msgs[a.msgs.length - 1].ts)
  }, [byContact, contactFilter, lo, hi, section])
```

5. Replace `current` and `thread` with:

```ts
  const current =
    selected !== null && byContact.has(selected) && isAi(selected) === (section === 'ai') ? selected : (contacts[0]?.name ?? null)
  const currentTitle = current ? convoTitle(byContact.get(current) ?? [], current) : 'Parley'
  const thread = useMemo(() => {
    if (!current) return []
    const all = inRange(byContact.get(current) ?? [], lo, hi)
    if (showTools && showThinking) return all
    return all.filter((m) => (showTools || m.kind !== 'tool') && (showThinking || m.kind !== 'thinking'))
  }, [byContact, current, lo, hi, showTools, showThinking])
```

6. Use `currentTitle` in place of the conversation name:
   - in `exportView`, change `${current}` in the file name to `${currentTitle}`;
   - in the `document.title` effect, change `${current} · Parley` to `${currentTitle} · Parley` and add `currentTitle` to its deps;
   - in the Toolbar `title`, use `currentTitle`;
   - pass `title={currentTitle}` to `<Thread>`.
7. Under the `SearchField` in `.searchRow`, add:

```tsx
            <div className={styles.sections}>
              <Segmented
                label="Show"
                wide
                value={section}
                options={SECTIONS}
                onChange={(v) => {
                  update({ section: v })
                  setFocus(null)
                }}
              />
            </div>
```

8. Pass `empty` to `<Sidebar>`:

```tsx
empty={contactFilter || from || to ? 'No conversations match the filters.' : section === 'ai' ? 'No AI chats yet. Import Claude Code or ChatGPT history.' : 'No conversations yet.'}
```

9. In `src/App.module.css`, add:

```css
.sections {
  margin-top: 8px;
}
```

- [ ] **Step 9: Verify**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, no errors.

Manual:
- Messages shows people and groups; AI Chats shows Claude Code and ChatGPT sessions with readable titles.
- In a WhatsApp group, each sender's name appears above their run of bubbles, and system lines are centred in grey.
- In a Claude Code chat, tool calls are single-line mono rows and thinking is hidden. Turning on Settings → Show thinking shows italic rows.
- Search in AI Chats finds a session by title.
- The old `.jsonl` archive looks exactly as before.

---

### Task 11: Markdown renderer (lazy) for AI chats

**Files:**
- Create: `src/lib/markdown.ts`, `src/lib/markdown.test.ts`, `src/components/Markdown/Markdown.tsx`, `src/components/Markdown/Markdown.module.css`, `src/components/Markdown/LazyMarkdown.tsx`
- Modify: `package.json`, `src/components/Thread/Thread.tsx`

**Interfaces:**
- Consumes: `useSettings` (`renderMarkdown`).
- Produces: `safeHref(href): string | null`, `slug(text): string`, `plain(text): string` (markdown.ts); `<Markdown text variant? />` with `variant: 'bubble' | 'doc'` (doc adds heading ids); and `LazyMarkdown`, the same component loaded on demand.

- [ ] **Step 1: Install marked**

Run: `npm install marked@18`

- [ ] **Step 2: Write the failing test** at `src/lib/markdown.test.ts`

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lexer, type Tokens } from 'marked'
import { plain, safeHref, slug } from './markdown.ts'

test('safeHref allows web, mail and in-page links only', () => {
  assert.equal(safeHref('https://example.com/a?b=1'), 'https://example.com/a?b=1')
  assert.equal(safeHref('mailto:a@b.co'), 'mailto:a@b.co')
  assert.equal(safeHref('#launch-plan'), '#launch-plan')
  assert.equal(safeHref('javascript:alert(1)'), null)
  assert.equal(safeHref('data:text/html,x'), null)
  assert.equal(safeHref('./relative.md'), null)
})

test('slug makes GitHub-style anchors', () => {
  assert.equal(slug('Launch Plan: v2!'), 'launch-plan-v2')
  assert.equal(slug('Día uno'), 'día-uno')
})

test('plain shows marked text tokens as the author wrote them', () => {
  const p = lexer('Tom & Jerry <3 "quotes"')[0] as Tokens.Paragraph
  assert.equal(p.tokens.map((t) => ('text' in t && typeof t.text === 'string' ? plain(t.text) : '')).join(''), 'Tom & Jerry <3 "quotes"')
})
```

- [ ] **Step 3: Run it to see it fail**

Run: `node --test src/lib/markdown.test.ts`
Expected: FAIL, `./markdown.ts` not found.

- [ ] **Step 4: Implement** `src/lib/markdown.ts`

```ts
/** Imported text decides link targets, so only web, mail and in-page links survive: no javascript:, data: or file paths. */
export function safeHref(href: string): string | null {
  if (/^#[\p{L}\p{N}_-]*$/u.test(href)) return href
  try {
    const u = new URL(href)
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:' ? u.href : null
  } catch (e) {
    if (e instanceof TypeError) return null
    throw e
  }
}

export const slug = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** marked may hand text tokens over HTML-escaped; React escapes on its own, so undo it to avoid showing "&amp;". */
export const plain = (text: string) => (text.includes('&') ? text.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e] ?? e) : text)
```

- [ ] **Step 5: Run the test to see it pass**

Run: `node --test src/lib/markdown.test.ts`
Expected: PASS. If `plain` fails because marked leaves text raw and splits on `&`, fix only the test's expectation-building line, not `plain`. The point is that rendered text equals the source.

- [ ] **Step 6: Create** `src/components/Markdown/Markdown.tsx`

```tsx
import { Fragment, useMemo, type ReactNode } from 'react'
import { lexer, type Token, type Tokens } from 'marked'
import { plain, safeHref, slug } from '../../lib/markdown.ts'
import styles from './Markdown.module.css'

type Ctx = { ids: boolean }

function Link({ href, children }: { href: string; children: ReactNode }) {
  const safe = safeHref(href)
  if (!safe) return <span>{children}</span>
  return safe.startsWith('#') ? (
    <a href={safe}>{children}</a>
  ) : (
    <a href={safe} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

function inline(tokens: readonly Token[] | undefined): ReactNode[] {
  return (tokens ?? []).map((t, i) => {
    switch (t.type) {
      case 'strong':
        return <strong key={i}>{inline((t as Tokens.Strong).tokens)}</strong>
      case 'em':
        return <em key={i}>{inline((t as Tokens.Em).tokens)}</em>
      case 'del':
        return <del key={i}>{inline((t as Tokens.Del).tokens)}</del>
      case 'codespan':
        return <code key={i}>{plain((t as Tokens.Codespan).text)}</code>
      case 'br':
        return <br key={i} />
      case 'link': {
        const l = t as Tokens.Link
        return (
          <Link key={i} href={l.href}>
            {inline(l.tokens)}
          </Link>
        )
      }
      case 'image': {
        // Remote images would leak that the file was opened, so they show as a link instead of loading.
        const im = t as Tokens.Image
        return (
          <Link key={i} href={im.href}>
            {`Image: ${im.text || im.href}`}
          </Link>
        )
      }
      case 'text':
      case 'escape': {
        const tt = t as Tokens.Text
        return tt.tokens ? <Fragment key={i}>{inline(tt.tokens)}</Fragment> : <Fragment key={i}>{plain(tt.text)}</Fragment>
      }
      case 'checkbox':
        return null
      default:
        // Raw HTML and anything unknown is shown as text, so imported files can never inject markup.
        return <Fragment key={i}>{'raw' in t && typeof t.raw === 'string' ? t.raw : ''}</Fragment>
    }
  })
}

function blocks(tokens: readonly Token[], ctx: Ctx): ReactNode[] {
  return tokens.map((t, i) => block(t, i, ctx))
}

function block(t: Token, key: number, ctx: Ctx): ReactNode {
  switch (t.type) {
    case 'heading': {
      const h = t as Tokens.Heading
      const Tag = (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const)[Math.min(Math.max(h.depth, 1), 6) - 1]
      return (
        <Tag key={key} id={ctx.ids ? slug(h.text) : undefined}>
          {inline(h.tokens)}
        </Tag>
      )
    }
    case 'paragraph':
      return <p key={key}>{inline((t as Tokens.Paragraph).tokens)}</p>
    case 'code': {
      const c = t as Tokens.Code
      return (
        <pre key={key}>
          <code data-lang={c.lang || undefined}>{c.text}</code>
        </pre>
      )
    }
    case 'blockquote':
      return <blockquote key={key}>{blocks((t as Tokens.Blockquote).tokens, ctx)}</blockquote>
    case 'list': {
      const l = t as Tokens.List
      const items = l.items.map((it, j) => (
        <li key={j}>
          {it.task && <input type="checkbox" checked={it.checked === true} disabled readOnly />}
          {it.loose
            ? blocks(it.tokens, ctx)
            : it.tokens.map((x, k) => (x.type === 'text' ? <Fragment key={k}>{inline((x as Tokens.Text).tokens ?? [x])}</Fragment> : block(x, k, ctx)))}
        </li>
      ))
      return l.ordered ? (
        <ol key={key} start={typeof l.start === 'number' && l.start !== 1 ? l.start : undefined}>
          {items}
        </ol>
      ) : (
        <ul key={key}>{items}</ul>
      )
    }
    case 'table': {
      const tb = t as Tokens.Table
      return (
        <div key={key} className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                {tb.header.map((c, j) => (
                  <th key={j} style={{ textAlign: tb.align[j] ?? undefined }}>
                    {inline(c.tokens)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tb.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((c, j) => (
                    <td key={j} style={{ textAlign: tb.align[j] ?? undefined }}>
                      {inline(c.tokens)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }
    case 'hr':
      return <hr key={key} />
    case 'space':
      return null
    case 'text': {
      const tt = t as Tokens.Text
      return <p key={key}>{tt.tokens ? inline(tt.tokens) : plain(tt.text)}</p>
    }
    default:
      return <p key={key}>{'raw' in t && typeof t.raw === 'string' ? t.raw : ''}</p>
  }
}

export function Markdown({ text, variant = 'bubble' }: { text: string; variant?: 'bubble' | 'doc' }) {
  const tokens = useMemo(() => lexer(text), [text])
  return <div className={`${styles.md} ${variant === 'doc' ? styles.doc : ''}`}>{blocks(tokens, { ids: variant === 'doc' })}</div>
}
```

`inline((x as Tokens.Text).tokens ?? [x])`: when a tight list item's text token has no nested tokens, `[x]` renders it through the `text` case. If marked 18's `Token` type rejects `tb.align[j] ?? undefined` as a `textAlign` value, change it to `tb.align[j] || undefined`.

- [ ] **Step 7: Create** `src/components/Markdown/LazyMarkdown.tsx`

```tsx
import { lazy } from 'react'

// marked is ~19 kB gzipped; loading it on first use keeps the plain-chat startup as fast as before.
export const LazyMarkdown = lazy(() => import('./Markdown.tsx').then((m) => ({ default: m.Markdown })))
```

- [ ] **Step 8: Create** `src/components/Markdown/Markdown.module.css`

```css
.md {
  white-space: normal;
  overflow-wrap: anywhere;
}

.md > :first-child {
  margin-top: 0;
}

.md > :last-child {
  margin-bottom: 0;
}

.md p,
.md ul,
.md ol,
.md blockquote,
.md pre,
.md .tableWrap {
  margin: 0 0 0.6em;
}

.md h1,
.md h2,
.md h3,
.md h4,
.md h5,
.md h6 {
  margin: 0.8em 0 0.3em;
  font-weight: 600;
  line-height: 1.25;
}

.md h1 {
  font-size: 1.3em;
}

.md h2 {
  font-size: 1.18em;
}

.md h3 {
  font-size: 1.06em;
}

.md ul,
.md ol {
  padding-left: 1.4em;
}

.md li > input {
  margin: 0 6px 0 -1.2em;
}

.md code {
  padding: 0.05em 0.3em;
  border-radius: 4px;
  background: var(--fill-hover);
  font-family: var(--mono);
  font-size: 0.9em;
}

.md pre {
  padding: 8px 10px;
  border-radius: 8px;
  background: rgb(0 0 0 / 0.22);
  overflow-x: auto;
  white-space: pre;
}

.md pre code {
  padding: 0;
  background: none;
  font-size: 12px;
}

.md blockquote {
  padding-left: 10px;
  border-left: 3px solid var(--separator);
  color: var(--secondary);
}

.tableWrap {
  overflow-x: auto;
}

.md table {
  border-collapse: collapse;
  font-size: 0.92em;
}

.md th,
.md td {
  padding: 4px 8px;
  border: 0.5px solid var(--separator);
}

.md hr {
  height: 0.5px;
  border: none;
  background: var(--separator);
}

.doc {
  font-size: 15px;
  line-height: 1.6;
}

.doc h1 {
  font-size: 28px;
  letter-spacing: -0.01em;
}

.doc h2 {
  font-size: 21px;
  margin-top: 1.4em;
}

.doc h3 {
  font-size: 17px;
}

.doc pre {
  background: var(--fill);
}

@media print {
  .md {
    color: #000;
  }

  .md pre,
  .md code {
    background: #f2f2f2 !important;
  }

  .md blockquote {
    color: #444;
  }

  .md a {
    color: #000;
  }
}
```

- [ ] **Step 9: Render markdown bubbles in Thread**

In `src/components/Thread/Thread.tsx`:
1. Change the React import to include `Suspense`, and add `import { useSettings } from '../../lib/settings.ts'` and `import { LazyMarkdown } from '../Markdown/LazyMarkdown'`.
2. Add `renderMd: boolean` to `RowProps`. In `Thread()`, add `const renderMd = useSettings((s) => s.renderMarkdown)` and pass `renderMd` in `rowProps`. In `ThreadRow`, destructure `renderMd`.
3. In the non-editing branch from Task 10, replace `<Linkified text={text} />` with:

```tsx
            m.format === 'md' && renderMd ? (
              <Suspense fallback={<Linkified text={text} />}>
                <LazyMarkdown text={text} />
              </Suspense>
            ) : (
              <Linkified text={text} />
            )
```

4. In `Thread.module.css`, make code readable in blue bubbles:

```css
.mine .bubble pre {
  background: rgb(0 0 0 / 0.18);
}

.mine .bubble code {
  background: rgb(255 255 255 / 0.18);
}
```

- [ ] **Step 10: Verify**

Run: `npm test && npm run typecheck && npm run lint && npm run build`
Expected: all pass. The build output lists a separate `Markdown-*.js` chunk of about 19 kB gzipped, and the main chunk grows by under 2 kB compared with `main`. Record both sizes for the Task 15 summary.

Manual:
- A Claude Code reply with a code block, a list and a table renders formatted, and scrolling stays smooth.
- Settings → Format AI replies off shows raw text.
- A prompt containing `<img src=x onerror=alert(1)>` shows as literal text with no alert.
- A link to `javascript:` isn't clickable.

---

### Task 12: Documents section (Markdown reader)

**Files:**
- Create: `src/components/DocsList/DocsList.tsx`, `src/components/DocsList/DocsList.module.css`, `src/components/DocView/DocView.tsx`, `src/components/DocView/DocView.module.css`
- Modify: `src/components/Toolbar/Toolbar.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: `Doc`, `docTitle`, `wordCount` and `db.deleteDoc` (Task 9); `LazyMarkdown` (Task 11); `SECTIONS` (Task 10).
- Produces: `<DocsList docs current query onSelect />`, `<DocView doc />`; Toolbar props `mode: 'chat' | 'doc'`; `SearchField` prop `placeholder`; App `currentDoc`; and the `Icon` name `doc`.

- [ ] **Step 1: Extend Toolbar**

In `src/components/Toolbar/Toolbar.tsx`:
1. Add to `PATHS`: `doc: 'M6.5 2.5h5L15 6v10.5A1.5 1.5 0 0 1 13.5 18h-7A1.5 1.5 0 0 1 5 16.5v-12.5A1.5 1.5 0 0 1 6.5 2.5ZM11 2.5v4h4',`.
2. Give `SearchField` an optional `placeholder?: string` prop (default `'Search'`), and use it for both `placeholder` and `aria-label`.
3. Add `mode: 'chat' | 'doc'` to `ToolbarProps`. Wrap the contact-filter `<label>` and the dates `<div>` in `{p.mode === 'chat' && (<>…</>)}`.

- [ ] **Step 2: Create** `src/components/DocsList/DocsList.tsx`

```tsx
import { docTitle, type Doc } from '../../lib/docs.ts'
import { fmtShort } from '../../lib/format.ts'
import { Icon } from '../Toolbar/Toolbar'
import styles from './DocsList.module.css'

type Props = { docs: readonly Doc[]; current: string | null; query: string; onSelect: (id: string) => void }

export function DocsList({ docs, current, query, onSelect }: Props) {
  const q = query.trim().toLowerCase()
  const shown = q ? docs.filter((d) => docTitle(d).toLowerCase().includes(q) || d.text.toLowerCase().includes(q)) : docs
  if (!docs.length) return <p className={styles.empty}>No documents yet. Drop .md files to read them here.</p>
  if (!shown.length) return <p className={styles.empty}>No documents match “{query}”.</p>
  return (
    <ul className={styles.list}>
      {shown.map((d) => (
        <li key={d.id}>
          <button className={styles.item} aria-current={d.id === current ? 'true' : undefined} onClick={() => onSelect(d.id)}>
            <span className={styles.icon}>
              <Icon name="doc" size={18} />
            </span>
            <span className={styles.lines}>
              <span className={styles.name}>{docTitle(d)}</span>
              <span className={styles.meta}>
                {d.name} · {fmtShort(d.added)}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
```

`src/components/DocsList/DocsList.module.css`:

```css
.list {
  height: 100%;
  margin: 0;
  padding: 0 10px;
  list-style: none;
  overflow-y: auto;
}

.item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: 8px;
  background: none;
  text-align: left;
}

.item:hover {
  background: var(--fill);
}

.item[aria-current='true'] {
  background: var(--accent);
  color: #fff;
}

.item[aria-current='true'] .meta,
.item[aria-current='true'] .icon {
  color: rgb(255 255 255 / 0.8);
}

.icon {
  flex: none;
  color: var(--secondary);
}

.lines {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.name {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  font-size: 11px;
  color: var(--secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty {
  padding: 24px 20px;
  text-align: center;
  color: var(--secondary);
}
```

- [ ] **Step 3: Create** `src/components/DocView/DocView.tsx`

```tsx
import { Suspense } from 'react'
import { docTitle, type Doc } from '../../lib/docs.ts'
import { LazyMarkdown } from '../Markdown/LazyMarkdown'
import styles from './DocView.module.css'

export function DocView({ doc }: { doc: Doc }) {
  return (
    <article className={styles.doc} aria-label={docTitle(doc)}>
      <div className={styles.page}>
        <Suspense fallback={<pre className={styles.raw}>{doc.text}</pre>}>
          <LazyMarkdown text={doc.text} variant="doc" />
        </Suspense>
      </div>
    </article>
  )
}
```

`src/components/DocView/DocView.module.css`:

```css
.doc {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 32px 40px 72px;
  animation: doc-in 0.3s ease-out;
}

@keyframes doc-in {
  from {
    opacity: 0;
  }
}

.page {
  max-width: 720px;
  margin: 0 auto;
}

.raw {
  white-space: pre-wrap;
  font-family: var(--mono);
  font-size: 13px;
}
```

- [ ] **Step 4: Wire documents into App**

In `src/App.tsx`:

1. Imports: `DocsList`, `DocView`, and `docTitle, wordCount` from `./lib/docs.ts` (merge with the existing import).
2. Add `{ value: 'docs', label: 'Docs' }` to `SECTIONS`.
3. State: `const [selectedDoc, setSelectedDoc] = useState(() => localStorage.getItem('cv.doc'))`.
4. Derived:

```ts
  const sortedDocs = useMemo(() => [...docs].sort((a, b) => b.added - a.added), [docs])
  const currentDoc = sortedDocs.find((d) => d.id === selectedDoc) ?? sortedDocs[0] ?? null
  const docWords = useMemo(() => (currentDoc ? wordCount(currentDoc.text) : 0), [currentDoc])
  const inDocs = section === 'docs'
```

5. Remove a document:

```ts
  const removeDoc = () => {
    if (!currentDoc) return
    setConfirm({
      title: `Remove “${docTitle(currentDoc)}”?`,
      body: 'This removes the document from this browser. Your original file isn’t touched.',
      action: 'Remove',
      destructive: true,
      onConfirm: () =>
        void db.deleteDoc(currentDoc.id).then(() => setDocs((prev) => prev.filter((d) => d.id !== currentDoc.id)), fail),
    })
  }
```

6. In `fileItems`, change the Export Conversation item's `disabled` to `inDocs || !(current && thread.length)`, and append `SEPARATOR, { label: 'Remove Document…', disabled: !(inDocs && currentDoc), run: removeDoc }`.
7. In the arrow-key `onKey` handler, right after the `INPUT|TEXTAREA|SELECT` guard, add `if (section === 'docs') return`, and add `section` to that effect's deps.
8. In `.searchRow`, pass `placeholder={inDocs ? 'Search documents' : section === 'ai' ? 'Search AI chats' : 'Search messages'}` to `SearchField`.
9. Replace the `.sideBody` contents with:

```tsx
            {!booted ? null : inDocs ? (
              <DocsList
                docs={sortedDocs}
                current={currentDoc?.id ?? null}
                query={query}
                onSelect={(id) => {
                  setSelectedDoc(id)
                  localStorage.setItem('cv.doc', id)
                }}
              />
            ) : results ? (
              /* …existing <SearchResults …/> unchanged… */
            ) : byContact.size ? (
              /* …existing <Sidebar …/> unchanged… */
            ) : (
              <p className={styles.quiet}>No conversations yet</p>
            )}
```

Also change the `results` memo condition to `!inDocs && deferredQuery.length >= 2 ? … : null`, and add `inDocs` to its deps.

10. Toolbar props:

```tsx
            mode={inDocs ? 'doc' : 'chat'}
            title={inDocs ? (currentDoc ? docTitle(currentDoc) : 'Docs') : currentTitle}
            subtitle={
              inDocs
                ? currentDoc
                  ? `${docWords.toLocaleString()} words · ${Math.max(1, Math.round(docWords / 230))} min read`
                  : ''
                : current
                  ? `${thread.length.toLocaleString()} ${thread.length === 1 ? 'message' : 'messages'}`
                  : ''
            }
            onExportView={!inDocs && current && thread.length ? exportView : null}
```

11. Replace the `.contentBody` contents with:

```tsx
            {!booted ? (
              <p className={styles.quiet}>Opening saved messages…</p>
            ) : inDocs ? (
              currentDoc ? (
                <DocView key={currentDoc.id} doc={currentDoc} />
              ) : (
                <DropZone onFiles={(files) => void importFiles(files)} />
              )
            ) : byContact.size === 0 ? (
              <DropZone onFiles={(files) => void importFiles(files)} />
            ) : current ? (
              /* …existing <Thread …/> unchanged… */
            ) : (
              <p className={styles.quiet}>Select a conversation</p>
            )}
```

12. In the `document.title` effect, use `inDocs && currentDoc ? docTitle(currentDoc) : currentTitle` for the name part, and add `inDocs` and `currentDoc` to its deps.

- [ ] **Step 5: Verify**

Run: `npm run typecheck && npm run lint`
Expected: no errors.

Manual:
- Docs lists imported `.md` files, newest first, with their H1 titles.
- Opening one shows a centred reading column with headings, code, tables and task lists.
- A `[link](#some-heading)` scrolls inside the document, and remote images show as "Image: …" links with no network request (check DevTools → Network).
- Search filters documents. The toolbar shows the word count and read time and hides the contact and date filters.
- File → Remove Document… removes it after you confirm.
- Switching back to Messages restores the chat exactly.

---

### Task 13: Redaction

**Files:**
- Create: `src/lib/redact.ts`, `src/lib/redact.test.ts`

**Interfaces:**
- Consumes: `RedactOptions` (prefs.ts).
- Produces: `aliases(people): Map<string, string>`, `nameMatcher(aliases): (s: string) => string`, and `redactor(options, people): (s: string) => string`.

- [ ] **Step 1: Write the failing test** at `src/lib/redact.test.ts`

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULTS, type RedactOptions } from './prefs.ts'
import { aliases, nameMatcher, redactor } from './redact.ts'

const opts = (o: Partial<RedactOptions>): RedactOptions => ({ ...DEFAULTS.redact, emails: false, phones: false, numbers: false, names: false, ...o })

test('emails are masked', () => {
  assert.equal(redactor(opts({ emails: true }), [])('write to ana.ruiz@example.co.uk now'), 'write to [email] now')
})

test('phones need a + or 10 digits, so dates and times stay', () => {
  const r = redactor(opts({ phones: true }), [])
  assert.equal(r('Call +44 20 7946 0958 or (555) 123-4567 on 2024-03-12 at 10:30'), 'Call [phone] or [phone] on 2024-03-12 at 10:30')
  assert.equal(r('+91 98765 43210'), '[phone]')
  assert.equal(r('room 4521'), 'room 4521')
})

test('long numbers cover cards and codes but not years', () => {
  assert.equal(redactor(opts({ numbers: true }), [])('Card 4111 1111 1111 1111, code 482913, year 2024'), 'Card [number], code [number], year 2024')
})

test('names become stable aliases, by full name or any part, whole words only', () => {
  const a = aliases(['Ana Ruiz', 'Sam Lee'])
  assert.deepEqual([...a.values()], ['Person A', 'Person B'])
  assert.equal(nameMatcher(a)('ana said Banana to SAM and Ruiz'), 'Person A said Banana to Person B and Person A')
  assert.equal(redactor(opts({ names: true }), ['Ana Ruiz'])('Ana Ruiz: ana@x.io'), 'Person A: ana@x.io')
})

test('nothing on means text is unchanged', () => {
  assert.equal(redactor(opts({}), ['Ana'])('Ana +44 20 7946 0958'), 'Ana +44 20 7946 0958')
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --test src/lib/redact.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `src/lib/redact.ts`

```ts
import type { RedactOptions } from './prefs.ts'

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu
// Card-style groups of four, or any run of 6+ digits (account numbers, one-time codes).
const LONG_NUMBER = /(?<![\p{L}\p{N}])(?:\d{4}(?:[ -]\d{4}){2,}|\d{6,})(?![\p{L}\p{N}])/gu
// A leading + or at least 10 digits, so dates (8 digits) and times never match.
const PHONE = /(?<![\p{L}\p{N}+])(?:\+\d(?:[\s().-]{0,2}\d){6,14}|\(?\d(?:[\s().-]{0,2}\d){9,14})(?![\p{L}\p{N}])/gu

const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1))

export function aliases(people: readonly string[]): Map<string, string> {
  return new Map(people.map((p, i) => [p, `Person ${letter(i)}`]))
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Replaces each person's full name, and any single word of it, case-insensitively and only as whole words. */
export function nameMatcher(people: ReadonlyMap<string, string>): (s: string) => string {
  const lookup = new Map<string, string>()
  for (const [name, alias] of people) {
    for (const part of [name, ...name.split(/\s+/)]) {
      const k = part.toLowerCase()
      if (part.length >= 2 && !lookup.has(k)) lookup.set(k, alias)
    }
  }
  if (!lookup.size) return (s) => s
  const words = [...lookup.keys()].sort((a, b) => b.length - a.length).map(escapeRe)
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  return (s) => s.replace(re, (m) => lookup.get(m.toLowerCase()) ?? m)
}

/** Emails first (they contain digits and names), then long numbers, then phones, then names. */
export function redactor(o: RedactOptions, people: readonly string[]): (s: string) => string {
  const names = o.names ? nameMatcher(aliases(people)) : null
  return (s) => {
    let t = s
    if (o.emails) t = t.replace(EMAIL, '[email]')
    if (o.numbers) t = t.replace(LONG_NUMBER, '[number]')
    if (o.phones) t = t.replace(PHONE, '[phone]')
    return names ? names(t) : t
  }
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `node --test src/lib/redact.test.ts`
Expected: PASS, 5 tests.

---

### Task 14: Range selection, context menu, PDF export sheet and print views

**Files:**
- Create: `src/components/SelectionBar/SelectionBar.tsx`, `src/components/SelectionBar/SelectionBar.module.css`, `src/components/ExportSheet/ExportSheet.tsx`, `src/components/PrintView/PrintView.tsx`, `src/components/PrintView/PrintDoc.tsx`, `src/components/PrintView/PrintView.module.css`
- Modify: `src/lib/rows.ts`, `src/components/Thread/Thread.tsx`, `src/components/Thread/Thread.module.css`, `src/components/Toolbar/Toolbar.tsx`, `src/index.css`, `src/App.tsx`

**Interfaces:**
- Consumes: `redactor` (Task 13), `authorOf` (Task 10), `RedactOptions` and `useSettings().redact` (Task 1), `Menu`/`openMenu`/`SEPARATOR` (Task 3), `Markdown` (Task 11), `Doc` (Task 9).
- Produces:
  - `MsgRow.i` (the message's index in `msgs`).
  - New Thread props: `selecting`, `range`, `onPick`, `onStartSelect`, `onFail` and `footer`.
  - Toolbar props `selecting`, `onToggleSelect` and `onPrint`.
  - `<SelectionBar count onCancel onExport />`, `<ExportSheet title msgs onCancel onExport />`, `PrintJob`, `<PrintView job overrides onDone />` and `<PrintDoc doc onDone />`.

- [ ] **Step 1: Give rows their message index**

In `src/lib/rows.ts`, change `type MsgRow = { kind: 'msg'; msg: Msg; first: boolean; last: boolean; ts: number }` to add `i: number`. Change `for (const msg of msgs) {` to `for (const [i, msg] of msgs.entries()) {`, and the row literal to `{ kind: 'msg', msg, i, first, last: true, ts: msg.ts }`.

Run: `npm test`
Expected: PASS. The row tests only read `kind`, `first` and `last`.

- [ ] **Step 2: Selection and context menu in Thread**

In `src/components/Thread/Thread.tsx`:

1. Imports: add `type ReactNode` to the React import, plus `import { openMenu, SEPARATOR, type MenuItem } from '../../lib/menu.ts'` and `import { Menu } from '../Menu/Menu'`.
2. Add to `Props`:

```ts
  selecting: boolean
  range: readonly [number, number] | null
  onPick: (id: string, extend: boolean) => void
  onStartSelect: (id: string) => void
  onFail: (e: unknown) => void
  footer?: ReactNode
```

3. Add to `RowProps`:

```ts
  selecting: boolean
  range: readonly [number, number] | null
  onPick: (id: string, extend: boolean) => void
  onMenu: (m: Msg, x: number, y: number) => void
```

4. In `ThreadRow`, destructure `selecting, range, onPick, onMenu`. After `const editable = …`, add `const picked = range !== null && r.i >= range[0] && r.i <= range[1]`. Replace the row's outer `<div …>` opening tag with:

```tsx
    <div
      style={style}
      {...ariaAttributes}
      className={cx(styles.row, m.mine && styles.mine, r.first && styles.first, r.last && styles.last, selecting && styles.selecting, picked && styles.picked)}
      onClick={selecting ? (e) => onPick(m.id, e.shiftKey) : undefined}
      onContextMenu={(e) => {
        e.preventDefault()
        onMenu(m, e.clientX, e.clientY)
      }}
    >
      {selecting && (
        <button
          type="button"
          role="checkbox"
          aria-checked={picked}
          aria-label={`Select message at ${fmtTime(m.ts)}`}
          className={styles.check}
          onClick={(e) => {
            e.stopPropagation()
            onPick(m.id, e.shiftKey)
          }}
        />
      )}
```

Change the bubble's `onDoubleClick` and `title` conditions from `editable` to `editable && !selecting`.

5. In `Thread(...)`, destructure the new props. Add:

```tsx
  const [menuAt, setMenuAt] = useState<{ m: Msg; x: number; y: number } | null>(null)
  useEffect(() => {
    if (menuAt) openMenu('message-menu', DOMRect.fromRect({ x: menuAt.x, y: menuAt.y, width: 0, height: 0 }))
  }, [menuAt])
  const menuItems: MenuItem[] = menuAt
    ? [
        { label: 'Copy', run: () => void navigator.clipboard.writeText(overrides.get(menuAt.m.id) ?? menuAt.m.text).catch(onFail) },
        ...(menuAt.m.kind === undefined ? [{ label: 'Edit', run: () => setEditingId(menuAt.m.id) }] : []),
        ...(overrides.has(menuAt.m.id) ? [{ label: 'Revert Edit', run: () => onEdit(menuAt.m, menuAt.m.text) }] : []),
        SEPARATOR,
        { label: 'Select From Here', run: () => onStartSelect(menuAt.m.id) },
      ]
    : []
```

Pass `selecting, range, onPick, onMenu: (m, x, y) => setMenuAt({ m, x, y })` in `rowProps`.

6. Replace `<footer className={styles.composer}>…</footer>` with `{footer ?? (<footer className={styles.composer}>…unchanged…</footer>)}`. Just before `</section>`, add `<Menu id="message-menu" label="Message" items={menuItems} onClose={() => setMenuAt(null)} />`.

7. Append to `Thread.module.css`:

```css
.selecting {
  padding-left: 48px;
}

.check {
  position: absolute;
  left: 16px;
  top: 50%;
  width: 18px;
  height: 18px;
  padding: 0;
  translate: 0 -50%;
  border: 1.5px solid var(--tertiary);
  border-radius: 50%;
  background: none;
}

.picked .check {
  border-color: var(--accent);
  background: var(--accent) no-repeat center / 10px
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M1.5 5.2 4 7.5l4.5-5' fill='none' stroke='white' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
}

.picked .bubble {
  outline: 2px solid color-mix(in srgb, var(--accent) 55%, transparent);
  outline-offset: 1px;
}
```

A data-URI SVG is a local inline image, not a network request, so it keeps the local-only rule.

- [ ] **Step 3: Create** `src/components/SelectionBar/SelectionBar.tsx` and its CSS

```tsx
import { Button } from '../Controls/Controls'
import styles from './SelectionBar.module.css'

export function SelectionBar({ count, onCancel, onExport }: { count: number; onCancel: () => void; onExport: () => void }) {
  return (
    <footer className={styles.bar}>
      <span className={styles.text}>{count ? `${count.toLocaleString()} selected` : 'Click the first message, then the last. Shift-click extends.'}</span>
      <Button onClick={onCancel}>Cancel</Button>
      <Button variant="primary" disabled={!count} onClick={onExport}>
        Export PDF…
      </Button>
    </footer>
  )
}
```

`src/components/SelectionBar/SelectionBar.module.css`:

```css
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-top: 0.5px solid var(--separator);
  background: var(--material);
}

.text {
  flex: 1;
  font-size: 12px;
  color: var(--secondary);
}
```

- [ ] **Step 4: Create** `src/components/ExportSheet/ExportSheet.tsx`

```tsx
import { fmtDay } from '../../lib/format.ts'
import type { RedactOptions } from '../../lib/prefs.ts'
import { useSettings } from '../../lib/settings.ts'
import type { Msg } from '../../lib/types.ts'
import { Button, Switch } from '../Controls/Controls'
import { Dialog } from '../Dialog/Dialog'
import sheet from '../Dialog/Dialog.module.css'

type Props = { title: string; msgs: readonly Msg[]; onCancel: () => void; onExport: (o: RedactOptions) => void }

export function ExportSheet({ title, msgs, onCancel, onExport }: Props) {
  const saved = useSettings((s) => s.redact)
  const update = useSettings((s) => s.update)
  const set = (patch: Partial<RedactOptions>) => update({ redact: { ...saved, ...patch } })
  const first = msgs[0]
  const last = msgs.at(-1)
  return (
    <Dialog label="Export as PDF" onClose={onCancel}>
      <h2 className={sheet.title}>Export {msgs.length.toLocaleString()} {msgs.length === 1 ? 'message' : 'messages'} as PDF</h2>
      <p className={sheet.sub}>
        {title}
        {first && last ? ` · ${fmtDay(first.ts)} – ${fmtDay(last.ts)}` : ''}
      </p>
      <h3 className={sheet.heading}>Hide before sharing</h3>
      <Switch label="Email addresses" checked={saved.emails} onChange={(v) => set({ emails: v })} />
      <Switch label="Phone numbers" hint="Numbers starting with +, or 10 or more digits" checked={saved.phones} onChange={(v) => set({ phones: v })} />
      <Switch label="Long numbers" hint="6 or more digits: cards, accounts, one-time codes" checked={saved.numbers} onChange={(v) => set({ numbers: v })} />
      <Switch label="Names" hint="People become Person A, Person B…" checked={saved.names} onChange={(v) => set({ names: v })} />
      <h3 className={sheet.heading}>Text</h3>
      <Switch label="Include my edits" hint="Off keeps every message exactly as imported" checked={saved.edits} onChange={(v) => set({ edits: v })} />
      {msgs.length > 5000 && <p className={sheet.note}>Large exports can take a while to lay out before the print dialog opens.</p>}
      <p className={sheet.note}>In the print dialog, choose Save as PDF.</p>
      <div className={sheet.actions}>
        <Button size="large" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
          Cancel
        </Button>
        <Button size="large" variant="primary" onClick={() => onExport(saved)}>
          Export PDF…
        </Button>
      </div>
    </Dialog>
  )
}
```

- [ ] **Step 5: Create** `src/components/PrintView/PrintView.tsx`

```tsx
import { useEffect, useEffectEvent, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { authorOf } from '../../lib/convo.ts'
import { fmtDay, fmtTime } from '../../lib/format.ts'
import type { RedactOptions } from '../../lib/prefs.ts'
import { redactor } from '../../lib/redact.ts'
import { buildRows } from '../../lib/rows.ts'
import type { Msg, Overrides } from '../../lib/types.ts'
import styles from './PrintView.module.css'

export type PrintJob = { title: string; msgs: readonly Msg[]; options: RedactOptions }

const HIDDEN: [keyof RedactOptions, string][] = [
  ['emails', 'email addresses'],
  ['phones', 'phone numbers'],
  ['numbers', 'long numbers'],
  ['names', 'names'],
]

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

/** Prints once on mount; window.print() blocks until the dialog closes in Chrome, and afterprint fires everywhere. */
export function usePrintOnce(onDone: () => void) {
  const done = useEffectEvent(onDone)
  useEffect(() => {
    const after = () => done()
    window.addEventListener('afterprint', after)
    const raf = requestAnimationFrame(() => window.print())
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('afterprint', after)
    }
  }, [])
}

export function PrintView({ job, overrides, onDone }: { job: PrintJob; overrides: Overrides; onDone: () => void }) {
  const { title, msgs, options } = job
  const people = useMemo(() => [...new Set(msgs.map((m) => authorOf(m, title)))].filter((p) => p !== 'You'), [msgs, title])
  const redact = useMemo(() => redactor(options, people), [options, people])
  const rows = useMemo(() => buildRows(msgs), [msgs])
  usePrintOnce(onDone)
  const hidden = HIDDEN.filter(([k]) => options[k]).map(([, label]) => label)
  const first = msgs[0]
  const last = msgs.at(-1)
  return createPortal(
    <article className={styles.page}>
      <header className={styles.header}>
        <h1>{redact(title)}</h1>
        <p>
          {first && last ? `${fmtDay(first.ts)} – ${fmtDay(last.ts)} · ` : ''}
          {msgs.length.toLocaleString()} {msgs.length === 1 ? 'message' : 'messages'}
        </p>
        <p className={styles.note}>
          Exported from Parley on {fmtDay(Date.now())}.{' '}
          {options.edits ? 'Includes edits made in Parley, marked “edited”.' : 'Text exactly as imported; edits made in Parley are left out.'}
          {hidden.length ? ` Hidden before export: ${hidden.join(', ')}.` : ''}
        </p>
      </header>
      {rows.map((row, i) => {
        if (row.kind === 'day') {
          return (
            <h2 key={`d${i}`} className={styles.day}>
              {fmtDay(row.ts)}
            </h2>
          )
        }
        const m = row.msg
        const edited = options.edits ? overrides.get(m.id) : undefined
        const text = redact(edited ?? m.text)
        if (m.kind === 'system') {
          return (
            <p key={m.id} className={styles.system}>
              {text} · {fmtTime(m.ts)}
            </p>
          )
        }
        const author = m.mine && !options.names ? 'You' : redact(authorOf(m, title))
        return (
          <div key={m.id} className={cx(styles.row, m.mine && styles.mine)}>
            {row.first && <div className={styles.author}>{author}</div>}
            <div className={cx(styles.bubble, m.kind !== undefined && styles.muted)}>
              <span className={styles.text}>{text}</span>
              <span className={styles.meta}>
                {edited !== undefined && 'edited · '}
                {fmtTime(m.ts)}
              </span>
            </div>
          </div>
        )
      })}
    </article>,
    document.body,
  )
}
```

`react/only-export-components` may warn about the `usePrintOnce` export. If it does, move `usePrintOnce` into `src/components/PrintView/usePrintOnce.ts` and import it in both print files.

- [ ] **Step 6: Create** `src/components/PrintView/PrintDoc.tsx`

```tsx
import { createPortal } from 'react-dom'
import type { Doc } from '../../lib/docs.ts'
import { Markdown } from '../Markdown/Markdown'
import { usePrintOnce } from './PrintView'
import styles from './PrintView.module.css'

// Loaded lazily by App so marked stays out of the main bundle; Markdown renders synchronously, so print sees the whole doc.
export function PrintDoc({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  usePrintOnce(onDone)
  return createPortal(
    <article className={styles.page}>
      <Markdown text={doc.text} variant="doc" />
    </article>,
    document.body,
  )
}
```

- [ ] **Step 7: Create** `src/components/PrintView/PrintView.module.css`

```css
.page {
  display: none;
}

@media print {
  .page {
    display: block;
    color: #000;
    font: 10.5pt/1.35 -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;
  }

  .header {
    margin-bottom: 14pt;
    padding-bottom: 8pt;
    border-bottom: 0.5pt solid #ccc;
  }

  .header h1 {
    margin: 0 0 4pt;
    font-size: 16pt;
  }

  .header p {
    margin: 0 0 2pt;
  }

  .note {
    font-size: 9pt;
    color: #555;
  }

  .day {
    margin: 12pt 0 6pt;
    font-size: 9pt;
    font-weight: 600;
    text-align: center;
    color: #666;
    break-after: avoid;
  }

  .row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    margin: 2pt 0;
    break-inside: avoid;
  }

  .mine {
    align-items: flex-end;
  }

  .author {
    margin: 4pt 10pt 1pt;
    font-size: 8.5pt;
    color: #666;
  }

  .bubble {
    max-width: 75%;
    padding: 4pt 9pt;
    border-radius: 12pt;
    background: #e9e9eb;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .mine .bubble {
    background: #007aff;
    color: #fff;
  }

  .bubble.muted {
    background: none;
    color: #555;
    border: 0.5pt solid #ccc;
    font-size: 9pt;
  }

  .text {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .meta {
    display: block;
    margin-top: 2pt;
    font-size: 7.5pt;
    text-align: right;
    opacity: 0.7;
  }

  .system {
    margin: 4pt 0;
    font-size: 8.5pt;
    text-align: center;
    color: #666;
  }
}
```

Append to `src/index.css`:

```css
@media print {
  #root,
  #preloader {
    display: none !important;
  }

  :root,
  body {
    background: #fff !important;
  }

  @page {
    margin: 14mm;
  }
}
```

- [ ] **Step 8: Toolbar Select and PDF buttons**

In `src/components/Toolbar/Toolbar.tsx`:
1. Add to `PATHS`:

```ts
  select: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-3.5-8 2.5 2.5 4.5-5',
  print: 'M6 7V3h8v4M6 14H4.5A1.5 1.5 0 0 1 3 12.5v-4A1.5 1.5 0 0 1 4.5 7h11A1.5 1.5 0 0 1 17 8.5v4a1.5 1.5 0 0 1-1.5 1.5H14M6 11h8v6H6z',
```

2. Add to `ToolbarProps`: `selecting: boolean`, `onToggleSelect: (() => void) | null` and `onPrint: (() => void) | null`. Remove `onExportView` (it stays in the menus).
3. Replace the export `<button>` with:

```tsx
        <button
          className={styles.tool}
          onClick={p.onToggleSelect ?? undefined}
          disabled={!p.onToggleSelect}
          aria-pressed={p.selecting}
          aria-label="Select messages"
          title="Select messages to export"
        >
          <Icon name="select" size={17} />
        </button>
        <button className={styles.tool} onClick={p.onPrint ?? undefined} disabled={!p.onPrint} aria-label="Export as PDF" title="Export as PDF (⌘P)">
          <Icon name="print" size={17} />
        </button>
```

4. Delete the `export` entry from `PATHS` if nothing else uses it.

- [ ] **Step 9: Wire it into App**

In `src/App.tsx`:

1. Imports: `lazy, Suspense` (merge into the React import), `ExportSheet`, `SelectionBar`, `PrintView, type PrintJob`, and at module level:

```ts
const LazyPrintDoc = lazy(() => import('./components/PrintView/PrintDoc.tsx').then((m) => ({ default: m.PrintDoc })))
```

2. State:

```ts
  const [selecting, setSelecting] = useState(false)
  const [sel, setSel] = useState<{ a: string; b: string } | null>(null)
  const [exportFor, setExportFor] = useState<readonly Msg[] | null>(null)
  const [printJob, setPrintJob] = useState<PrintJob | null>(null)
  const [docPrint, setDocPrint] = useState<Doc | null>(null)
```

3. Derived and actions:

```ts
  const stopSelecting = () => {
    setSelecting(false)
    setSel(null)
  }
  const range = useMemo(() => {
    if (!sel) return null
    const a = thread.findIndex((m) => m.id === sel.a)
    const b = thread.findIndex((m) => m.id === sel.b)
    return a < 0 || b < 0 ? null : ([Math.min(a, b), Math.max(a, b)] as const)
  }, [sel, thread])
  const pick = (id: string, extend: boolean) =>
    setSel((s) => (!s ? { a: id, b: id } : extend || s.a === s.b ? { a: s.a, b: id } : { a: id, b: id }))
  const startExport = () => {
    if (inDocs) {
      if (currentDoc) setDocPrint(currentDoc)
      return
    }
    const msgs = range ? thread.slice(range[0], range[1] + 1) : thread
    if (msgs.length) setExportFor(msgs)
  }
  const canExport = inDocs ? currentDoc !== null : thread.length > 0
```

4. Reset the selection when the view changes. Call `stopSelecting()` inside `select()`, inside the Segmented `onChange`, and inside the Toolbar `onRange`. In the existing Escape branch of `onKey`, add as its first lines:

```ts
        if (document.querySelector('dialog[open]')) return
        stopSelecting()
```

5. Menus: in `fileItems`, after Export Everything, add `{ label: 'Export as PDF…', shortcut: '⌘P', disabled: !canExport, run: startExport }`. Change the Edit menu items to:

```ts
[
  { label: 'Find', shortcut: '⌘F', run: focusSearch },
  SEPARATOR,
  { label: 'Select Messages', checked: selecting, disabled: inDocs || !thread.length, run: () => (selecting ? stopSelecting() : setSelecting(true)) },
]
```

6. Toolbar props: remove `onExportView`, and add:

```tsx
            selecting={selecting}
            onToggleSelect={!inDocs && thread.length ? () => (selecting ? stopSelecting() : setSelecting(true)) : null}
            onPrint={canExport ? startExport : null}
```

7. Thread props:

```tsx
                selecting={selecting}
                range={range}
                onPick={pick}
                onStartSelect={(id) => {
                  setSelecting(true)
                  setSel({ a: id, b: id })
                }}
                onFail={fail}
                footer={selecting ? <SelectionBar count={range ? range[1] - range[0] + 1 : 0} onCancel={stopSelecting} onExport={startExport} /> : undefined}
```

8. Next to the other dialogs:

```tsx
      {exportFor && (
        <ExportSheet
          title={currentTitle}
          msgs={exportFor}
          onCancel={() => setExportFor(null)}
          onExport={(options) => {
            setPrintJob({ title: currentTitle, msgs: exportFor, options })
            setExportFor(null)
          }}
        />
      )}
      {printJob && (
        <PrintView
          job={printJob}
          overrides={overrides}
          onDone={() => {
            setPrintJob(null)
            stopSelecting()
          }}
        />
      )}
      {docPrint && (
        <Suspense fallback={null}>
          <LazyPrintDoc doc={docPrint} onDone={() => setDocPrint(null)} />
        </Suspense>
      )}
```

- [ ] **Step 10: Verify**

Run: `npm test && npm run typecheck && npm run lint && npm run build`
Expected: all pass, no errors.

Manual, in Chrome and Safari:
- Toolbar Select shows check circles. Click one message and then a later one, and every message between them is selected. Shift-click extends the selection.
- Right-click → Select From Here starts selecting. Copy puts the text on the clipboard. Edit opens the editor, and Revert Edit appears only on edited messages.
- Export PDF… opens the sheet, and your options are remembered next time.
- With phones and names on, the print preview shows the header with the date range, count, the "Hidden before export" note and "Text exactly as imported", plus Messages-style bubbles with blue for yours, day headings and times. Phone numbers show as [phone], and names as Person A/B in labels, text and title.
- Save as PDF produces a file.
- With nothing selected, ⌘P exports the whole visible view.
- In Docs, ⌘P prints the document formatted, black on white, even in dark mode.
- After the print dialog closes, the app returns to normal and selection ends.
- Esc while the Export sheet is open closes only the sheet.

---

### Task 15: README, final checks and bundle report

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update the README**

1. Change the tagline under the title to `Read your chats and notes like a messenger.`
2. Replace the first paragraph with: "Drop chat exports (WhatsApp, ChatGPT, Claude Code, or Parley `.jsonl`) and Markdown files, and Parley turns them into threads and documents you can scroll, search, edit and export. Everything runs in your browser: files are read on your device, saved to IndexedDB, and never uploaded."
3. Add these bullets at the top of **Features**:

```markdown
- **Opens real exports.** WhatsApp `.txt` (Android and iPhone, groups included), ChatGPT `conversations.json`, and Claude Code sessions (File → Import Claude Code Folder…). Parley asks once which WhatsApp sender is you.
- **AI chats** get their own section, with formatted Markdown replies, tool calls and optional thinking.
- **Docs**: drop `.md` files to read them with headings, tables, code and task lists. Remote images are never loaded.
- **Export a range as PDF.** Select from one message to another, choose what to hide (emails, phone numbers, long numbers, names), and save with a header that says what was hidden and whether edits are included.
- **Menu bar, context menus and Settings (⌘,)**, in a macOS look: system font, Messages bubbles, light, dark or automatic.
```

4. Replace the Keyboard bullet with: `- **Keyboard:** ⌘O add files, ⌘F search, ⌘E export conversation, ⇧⌘E export everything, ⌘P export PDF, ⌘, settings, ↑/↓ switch conversations, Esc clears search or selection.` Mention any shortcut that Task 3 or 4 found a browser keeps for itself.
5. In **File format**, add rows for the optional fields:

```markdown
| `from`   | string  | Optional. Sender inside a group, or the assistant in AI chats. |
| `kind`   | string  | Optional. `system`, `tool` or `thinking`. |
| `format` | string  | Optional. `md` renders the text as Markdown. |
| `title`  | string  | Optional. Display name when `name` is an id. |
| `id`     | string  | Optional. Written by Export so re-imports update instead of duplicating. |
```

6. In **Development**, change "The only runtime dependency is react-window" to: "Runtime dependencies: react-window, zustand (settings, ~1.5 kB gzipped) and marked (Markdown, ~19 kB gzipped, loaded only when Markdown is shown)."

- [ ] **Step 2: Full verification**

Run each command and paste the real output into the hand-off message:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Expected: every test passes, there are no type errors, there are no lint errors (report any warnings word for word), and the build succeeds. Record the gzipped sizes of the main chunk and the Markdown chunk from the build output.

- [ ] **Step 3: Regression pass on the main use case**

With an existing Parley `.jsonl` archive saved from before this branch:
- After upgrading, all conversations, edits (dots) and drafts are still there.
- Import, merge, replace, search, date filter, contact filter, edit, revert, drafts, ⌘F, ↑/↓, Export Conversation and Export Everything all still work.
- A 100k-message thread scrolls smoothly in both Messages and AI Chats.
- The first load doesn't fetch the Markdown chunk until an AI chat or document is opened (check DevTools → Network).

- [ ] **Step 4: Hand off without committing**

Report to the user:
- the branch name;
- the command outputs from Step 2;
- the bundle sizes;
- any shortcuts a browser kept for itself;
- the `shortcut:` comments added (run `grep -rn "shortcut:" src`).

Don't commit or push unless the user asks.

---

## Self-Review

**Spec coverage:**
- Requirement 1 (WhatsApp, including groups) is covered by Tasks 5, 6, 9 and 10.
- Requirement 2 (Claude Code) is covered by Tasks 7, 9 (folder import) and 10/11 (rendering).
- Requirement 3 (ChatGPT) is covered by Tasks 8, 9, 10 and 11.
- Requirement 4 (range PDF with redaction) is covered by Tasks 13 and 14.
- Requirement 5 (Markdown) is covered by Tasks 11 (bubbles) and 12 (documents), plus document printing in Task 14.
- Requirement 6 (buttons, menu bar, context menus, settings) is covered by Tasks 2, 3, 4 and 14 (context menu).
- Requirement 7 (Apple-only look) is covered by Tasks 1 and 2.
- Requirement 8 (main use case unchanged) is covered by Task 5 (ids are tested), Task 10 (Messages stays the default section), Task 11 (lazy loading keeps startup fast) and the Task 15 regression pass.

**Known limits, each marked in code with a `shortcut:` comment:**
- WhatsApp sender names can't contain ": ".
- Only English WhatsApp export file names are recognised.
- Claude Code user text that starts with "<" is dropped.
- A ChatGPT export without `current_node` uses the last node in the mapping.
- A "# " line inside a code block can become a document's title.

**Not built, so no one assumes it exists:**
- Claude.ai export.
- Instagram, Telegram and Discord exports.
- Zip import with media.
- Dropping a folder by drag (the folder picker covers it).
- Arrow keys between menu-bar menus.
- A table of contents in documents.
- Syntax highlighting.
- WhatsApp's own `*bold*`/`_italic_` formatting.
