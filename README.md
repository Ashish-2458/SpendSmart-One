# 💶 SpendSmart – AI Expense Tracker (Next.js PWA)

A mobile-first expense tracker with AI-powered grocery bill scanning, built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Chart.js**, **IndexedDB**, and **PWA** support.

## ✨ Features

- **📸 AI Bill Scanner (`/api/scan`)**: Snap a photo or upload a receipt (image or PDF) — Gemini AI extracts and translates items & prices server-side.
- **🇬🇧 Full Bill English Translation (`/api/translate`)**: Category-grouped translation modal with original German item names, deposits (`Pfand`), discounts, tax (`MwSt`), and payment method.
- **📦 Item Price Tracker**: Tracks the same item across all bills with latest price, trend arrows (`↑` / `↓`), average/min/max stats, and a price history chart.
- **📊 Dashboard**: Monthly total, bill count, unique item count, average per bill, monthly budget progress bar, 7-day spending bar chart, category breakdown doughnut, and top bought items.
- **➕ Quick Expenses & Bills Manager**: Log non-grocery expenses, filter bills & expenses by month or search term, and export JSON backups.
- **📱 Mobile PWA**: Installable on Android & iOS home screens (`display: standalone`) with camera capture and quick-action shortcuts.
- **💾 IndexedDB Storage**: Automatically migrates existing `localStorage` data (`spendsmart_*`) to IndexedDB so receipt photos aren't restricted by the 5 MB `localStorage` cap.

## 🚀 Local Development

1. Copy `.env.example` to `.env.local` and set your `GEMINI_API_KEY`:
   ```bash
   GEMINI_API_KEY=your_key_here
   ```
2. Install dependencies & run the dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000`.

## 🌐 Hosting Notes

Set `GEMINI_API_KEY` in your hosting provider's Environment Variables (Vercel, Netlify, Cloudflare, Railway, etc.). The API routes (`/api/scan` and `/api/translate`) keep the key on the server.

## 📁 Legacy Version

The original static HTML/CSS/JS prototype is preserved in `legacy/`.
