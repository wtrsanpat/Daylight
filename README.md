# Daylight ☀️ — Clipboard Time Machine for Mac

**Everything you copy, remembered locally. Nothing uploaded. Ever.**

Daylight lives in your Mac menu bar and quietly remembers every copy you make —
links, codes, addresses, passwords, grocery lists — so a month later you can
search your memory instead of re-copying from the source. It all stays in a
JSON file in Application Support on your own Mac: no account, no cloud, no
analytics, no network calls.

## The viral feature: mash ⌘V again

iCloud syncs your *latest* copy everywhere — and overwrites everything else.
Daylight's party trick is **⌘V again**: step backwards through your whole copy
history, one press at a time, like scrolling through a stack of everything you
ever pasted. The copy you need is never "the one you overwrote three copies
ago" again.

And it goes further:

- **It spots what you copied.** Links (with their site), one-time codes,
  addresses, API keys, and password-shaped text are classified automatically.
- **Codes expire on purpose.** A 6-digit verification code blurs itself out
  after 10 minutes. Sensitive items are blurred by default until you reveal them.
- **Search like memory.** Query the text, the site, or even the app you copied
  from ("that flight thing from Mail").
- **You set the forgetting.** 7 / 30 / 90 days, or forever. Pinned items are
  exempt. One button forgets everything — and that's the end of it, everywhere,
  because it was never anywhere else.

## Try the demo

The web demo at the repo root (`index.html`) is a pixel-finished macOS desktop
— menu bar, dock, frosted window — running the exact same logic in your
browser. Use the simulator chips under the window to "copy" an OTP, a flight,
an address, a Wi-Fi password… then mash **⌘V again** and search for them.
The demo stores everything in `localStorage` on this device only.

## Build the real Mac app

Requires macOS 13+ and Xcode 15+:

```bash
cd native-macos
swift run          # runs from the terminal during development
swift build -c release
```

For a shippable app, open `native-macos` in Xcode as a Swift Package with an
App target, or wrap the built executable in an `.app` bundle with an
`Info.plist` (`LSUIElement = true` for a menu-bar-only agent). The Swift
sources are the whole app:

| File | What it does |
|---|---|
| `DaylightApp.swift` | Menu-bar popover + window UI (SwiftUI) |
| `ClipboardMonitor.swift` | Polls `NSPasteboard.changeCount`, paste-back stack |
| `Classifier.swift` | Spots links, OTPs, keys, cards, addresses, secrets |
| `Store.swift` | Local JSON store in Application Support, retention pruning |

## Privacy, plainly

- No server. No account. No telemetry. The code makes **zero network calls**.
- History lives at `~/Library/Application Support/Daylight/history.json`.
- Delete that folder (or tap *Forget everything*) and Daylight knows nothing.

## Why this could go viral

Everyone has re-copied the same OTP, flight, or address three times in a week.
Daylight turns the most-used shortcut on the Mac — ⌘V — into a time machine,
and the demo above makes the pitch in ten seconds: copy, mash ⌘V again, watch
your past come back.

---

Made locally. ☀️
