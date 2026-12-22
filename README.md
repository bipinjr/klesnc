# HackMarch 2.0 — Registration and Live Attendance Platform

The official platform for **HackMarch 2.0**, the hackathon held at K.L.E. Society's S. Nijalingappa College (KLE SNC), Bengaluru, on 28 March 2026. Teams registered online, tracked their registration status, and were checked in at the venue with face recognition.

**Live:** [klesnc.online](https://klesnc.online)

![HackMarch 2.0 registration home page](docs/screenshot.webp)

## Features

- **Team registration:** registration form, confirmation page and a page to track registration status
- **Admin panel:** login-protected dashboard with participants, teams, bulk upload, reports, group reports and settings
- **Face recognition check-in:** live camera check-in that matches faces in the browser (TinyFaceDetector, GPU accelerated) and marks attendance
- **Arrivals board:** live view of who has checked in
- **QR code** on the registration confirmation page

## Tech stack

React 18 · TypeScript · Vite · Tailwind CSS · shadcn/ui · Supabase · @vladmandic/face-api · Vercel

## Run locally

```bash
git clone https://github.com/bipinjr/klesnc.git
cd klesnc
npm install
npm run dev
```

The app reads its Supabase URL and publishable key from `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).

## Team

Built by Lohith L, Bipin A, Darshan H S and Kaushal Ved.
