# Batua — Offline Multi-Wallet & Student Expense Tracker

A fast, installable, **100% offline** mobile-first web app for logging cash and multi-wallet expenses with exact timestamps—no bank/UPI/online payment sync required.

## Highlights
- **Monefy-Style Fast Logging:** Built-in inline calculator (`30+50`, `25*2`, `120-20`), preset chips (`+10`–`+200`), operator chips, and an optional **Tap-to-save** toggle—enter amount, tap a category, done in under 3 seconds.
- **Today's Timeline & Cash Runway:** Exact timestamp badges (`2:49 PM`, `11:05 AM`), wallet tags, daily spending limit bar, and a **7-day Cash Runway** estimate (*"~14 days left"*).
- **Multiple Offline Wallets:** Custom wallets with emoji, color, opening balance, and **Wallet Transfers** that move cash without counting as spending.
- **IOUs (Lent / Borrowed):** Track offline friend/roommate cash separately from expenses, with optional live wallet balance adjustment and one-tap **Settle**.
- **Calendar & History:** Toggle between grouped **List** view and a heatmap **Calendar** month grid—tap any day to inspect its exact entries and timestamps.
- **Flexible Allowance Cycles (Cashew-style):** Budget by **Daily**, **Weekly (Mon–Sun)**, **Monthly**, or **Custom start day** (e.g., allowance resets every 5th), plus category envelope caps.
- **Student Presets + Custom Categories:** Includes *Canteen, Tea / Snacks, Auto / Metro, Hostel / Mess, Printouts, Books*, plus add/remove custom categories and switch accent colors.
- **Installable Offline PWA:** `manifest.webmanifest`, `sw.js` (`batua-pwa-v14`), PNG icons, Android quick-log shortcut (`./?quick=1`), CSV export, and JSON backup/restore.

## Deploy Free (HTTPS) — Phase 3

### Option 1: Netlify Drop (Fastest — 30 seconds, no CLI)
1. Go to `https://app.netlify.com/drop`.
2. Drag and drop this entire `batua` folder onto the page.
3. Copy your live `https://...netlify.app` URL.
*(Uses `netlify.toml` and `_headers` automatically so `sw.js` stays fresh and `manifest.webmanifest` has the proper MIME type.)*

### Option 2: Cloudflare Pages
1. Upload this folder in **Cloudflare Dashboard → Workers & Pages → Create → Pages → Upload assets** (or connect your Git repo).
2. No build command required — output directory is `.`.

### Option 3: GitHub Pages
1. Create a new GitHub repo and push this local Git repo:
   ```bash
   git add .
   git commit -m "Initial Batua PWA"
   git remote add origin https://github.com/<your-username>/batua.git
   git push -u origin main
   ```
2. In the repo go to **Settings → Pages → Build and deployment → Deploy from branch (`main` / `/ (root)`)**.
*(Includes `.nojekyll` so static assets serve directly.)*

## Install on Your Phone
1. **Android (Chrome):** Open your deployed HTTPS link, tap **Install App** inside Batua (or Chrome menu → *Install app*). Long-press the Batua icon anytime for the **Log Expense** shortcut.
2. **iPhone (Safari):** Open your deployed HTTPS link → **Share** → **Add to Home Screen**.

Once installed, open Batua anytime—even in airplane mode—and tap to log!
