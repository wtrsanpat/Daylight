<p align="center">
  <img src="assets/hero.svg" alt="Daylight — Clipboard Time Machine for Mac" width="100%">
</p>

<p align="center">
  <img alt="macOS 13+" src="https://img.shields.io/badge/macOS-13%2B-1d9e48?style=flat-square&logo=apple&logoColor=white">
  <img alt="Built with Swift" src="https://img.shields.io/badge/built%20with-Swift-0a84ff?style=flat-square&logo=swift&logoColor=white">
  <img alt="100% local" src="https://img.shields.io/badge/100%25-local-1d9e48?style=flat-square">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-2a1403?style=flat-square">
</p>

<p align="center"><strong>Everything you copy, remembered locally. Nothing uploaded. Ever.</strong></p>

<p align="center">
  <img src="assets/screenshot-desktop.jpg" alt="Daylight window on a macOS desktop — searchable clipboard history with a blurred verification code, pinned NASA link and Memory Details pane" width="100%">
</p>
<p align="center"><sub>The Daylight window: timeline of everything you copied, with sensitive codes blurred, source apps labelled, and details on the right.</sub></p>

> **Contents** — [✨ Why ⌘V again](#-why-v-again) · [▶️ Try it in 30 seconds](#️-try-it-in-30-seconds) · [🍎 Build the Mac app](#-build-the-mac-app) · [📁 Project layout](#-project-layout) · [🔒 Privacy, plainly](#-privacy-plainly) · [🚀 Why this could go viral](#-why-this-could-go-viral)

---

Daylight lives in your Mac menu bar and quietly remembers every copy you make — links, codes, addresses, passwords, grocery lists — so a month later you can search your memory instead of re-copying from the source. It all stays in a JSON file in Application Support on your own Mac: **no account, no cloud, no analytics, no network calls.**

## ✨ Why ⌘V again

iCloud syncs your *latest* copy everywhere — and overwrites everything else. Daylight's party trick is **⌘V again**: step backwards through your whole copy history, one press at a time, like scrolling through a stack of everything you ever pasted. The copy you need is never "the one you overwrote three copies ago" again.

| ✨ &nbsp;**It spots what you copied**<br>Links (with their site), one-time codes, addresses, API keys, and password-shaped text are classified automatically. | ⏳ &nbsp;**Codes expire on purpose**<br>A 6-digit verification code blurs itself out after 10 minutes. Sensitive items are blurred by default until you reveal them. |
|:---|:---|
| 🔎 &nbsp;**Search like memory**<br>Query the text, the site, or even the app you copied from ("that flight thing from Mail"). | 🧹 &nbsp;**You set the forgetting**<br>7 / 30 / 90 days, or forever. Pinned items are exempt. One button forgets everything — and that's the end of it, everywhere, because it was never anywhere else. |

## ▶️ Try it in 30 seconds

No install needed — the interactive demo (`index.html`) is a pixel-finished macOS desktop running the exact same logic in your browser:

1. **Open `index.html`** in any browser (double-click it, or serve the folder: `npx serve .`).
2. **Tap a simulator chip** under the window — verification code, flight, address, Wi-Fi password… — to "copy" it.
3. **Mash `⌘V again`** (or press `⌘V`) to step backwards through your copies.
4. **Search** with `⌘K` — try "flight" or "Messages" — and watch matches highlight.

Everything stays in `localStorage` on this device only. Nothing is uploaded.

## 🍎 Build the Mac app

**You need:** macOS 13+ and Xcode 15+.

```bash
git clone https://github.com/wtrsanpat/Daylight.git
cd Daylight/native-macos
swift run
```

That launches Daylight right away (look for the ☀️ in your menu bar). To build an optimized binary instead:

```bash
swift build -c release
```

For a shippable app, open `native-macos` in Xcode as a Swift Package with an App target, or wrap the built executable in an `.app` bundle with an `Info.plist` (`LSUIElement = true` for a menu-bar-only agent).

## 📁 Project layout

| Path | What it is |
|---|---|
| `index.html` · `styles.css` · `app.js` | Interactive web demo (macOS desktop, dusk mode, simulator) |
| `native-macos/Sources/Daylight/DaylightApp.swift` | Menu-bar popover + window UI (SwiftUI) |
| `native-macos/Sources/Daylight/ClipboardMonitor.swift` | Polls `NSPasteboard.changeCount`, paste-back stack |
| `native-macos/Sources/Daylight/Classifier.swift` | Spots links, OTPs, keys, cards, addresses, secrets |
| `native-macos/Sources/Daylight/Store.swift` | Local JSON store in Application Support, retention pruning |
| `assets/` | Hero banner + screenshots used in this README |
| `.ui-skill/SKILL.md` | The design system every UI change in this repo follows |

## 🔒 Privacy, plainly

- 🔒 No server. No account. No telemetry. The code makes **zero network calls**.
- 💾 History lives at `~/Library/Application Support/Daylight/history.json`.
- 🗑️ Delete that folder (or tap *Forget everything*) and Daylight knows nothing.

## 🚀 Why this could go viral

Everyone has re-copied the same OTP, flight, or address three times in a week. Daylight turns the most-used shortcut on the Mac — ⌘V — into a time machine, and the demo above makes the pitch in ten seconds: copy, mash ⌘V again, watch your past come back.

---

<p align="center">Made locally. ☀️ · <a href="#-why-v-again">Back to top ↑</a></p>
