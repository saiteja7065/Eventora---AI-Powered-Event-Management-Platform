# Eventora – AI-Powered Event Management Platform

> Create events in seconds from a one-line idea, discover what's happening near you, and manage attendees in one place.

[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-green)](https://supabase.com/)
[![Groq](https://img.shields.io/badge/AI-Groq-orange)](https://groq.com/)

## ✨ Features

| Status | Feature |
|---|---|
| ✅ | **AI event creation** – title, description, categories, location and date from a prompt (Groq) |
| ✅ | **Cover images** – Unsplash suggestions, optional AI-generated banner (HuggingFace SDXL), or upload your own |
| ✅ | **Manual event creation**, editing and deletion |
| ✅ | **Onboarding** – interests and location |
| ✅ | **Discovery** – search, category / city / price / date / type filters, sorting, pagination |
| ✅ | **RSVP** – register / cancel, capacity limits, confirmation emails (Resend) |
| ✅ | **Organizer tools** – attendee list with CSV export |
| 🚧 | QR-coded tickets and "My Tickets" |
| 🚧 | QR check-in scanner and analytics dashboard |
| 🚧 | Free / Pro subscription limits and premium theming |
| 🚧 | Trending carousel, location-based browsing and personalized recommendations |

## 🚀 Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Framer Motion
- **Backend:** Node.js, Express, Prisma, Zod (run with `tsx`)
- **Database & Auth:** Supabase (PostgreSQL + Supabase Auth: email/password, GitHub, Google)
- **AI & APIs:** Groq (`openai/gpt-oss-120b`), HuggingFace SDXL, Unsplash, Resend

## 📦 Project Structure

```
eventora/
├── frontend/   # Next.js app (pages, components, API client)
├── backend/    # Express API
│   ├── prisma/schema.prisma   # Database schema (source of truth)
│   └── src/
│       ├── config/       # env loading, Supabase admin client
│       ├── controllers/  # Route handlers
│       ├── middleware/   # auth, rate limiting, uploads
│       ├── routes/
│       ├── services/     # Groq AI, banners, Unsplash, email
│       ├── validation/   # Zod request schemas
│       └── scripts/      # One-off maintenance scripts
├── shared/     # Code shared by frontend and backend (event categories, types)
└── package.json  # npm workspaces
```

Event categories live in [`shared/src/categories.ts`](shared/src/categories.ts). The AI generator, onboarding, filters and forms all use this list. Add or rename categories there only.

## 🛠️ Getting Started

### Prerequisites
- Node.js 18+
- A Supabase project
- A free Groq API key: https://console.groq.com/keys

### 1. Install
```bash
git clone https://github.com/saiteja7065/Eventora---AI-Powered-Event-Management-Platform.git
cd Eventora---AI-Powered-Event-Management-Platform
npm install
```

### 2. Environment variables
Copy the examples and fill in your values:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```
The backend needs `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `DATABASE_URL`, `DIRECT_URL` and `GROQ_API_KEY`. Unsplash, HuggingFace and Resend keys are optional, and their features switch off when the key is missing.

> Never commit `.env` files or paste real keys into docs.

### 3. Database
```bash
npm run prisma:generate --workspace=backend
npm run db:push --workspace=backend   # create tables + enable Row Level Security
```
`db:push` also runs [`prisma/rls.sql`](backend/prisma/rls.sql), which turns on Row Level Security so the public Supabase REST API can't read or write app tables. The backend connects as the `postgres` role and isn't affected by RLS.
See [DATABASE_SETUP.md](DATABASE_SETUP.md) for creating the Supabase project and [AUTH_SETUP.md](AUTH_SETUP.md) for OAuth providers.

### 4. Run
```bash
npm run dev
```
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000 (`GET /health`)

### Useful scripts
| Command | What it does |
|---|---|
| `npm run build` | Type-checks shared + backend, builds the frontend |
| `npm run test:e2e --workspace=backend` | API end-to-end test (50 checks) against the running backend. Needs test accounts in `.env.test.local` (gitignored): `TEST_ORGANIZER_EMAIL/PASSWORD`, `TEST_ATTENDEE_EMAIL/PASSWORD` |
| `npm run db:normalize-categories --workspace=backend` | Dry run: shows how old events' categories map to the current list (add `-- --apply` to save) |

## 🔌 API overview

| Method | Path | Auth |
|---|---|---|
| POST | `/api/ai/generate-event` | required, 20 requests/hour |
| GET | `/api/events` | public (published events only) |
| GET | `/api/events/:id` | public; drafts only for their creator |
| POST / PATCH / DELETE | `/api/events[/:id]` | required (owner only for PATCH/DELETE) |
| POST | `/api/events/upload-image` | required |
| GET | `/api/events/my-events`, `/api/events/my-registrations` | required |
| POST / DELETE | `/api/events/:id/register` | required |
| GET | `/api/events/:id/attendees` | organizer only |
| GET / POST / DELETE | `/api/user/preferences` | required |

## 👨‍💻 Author

**Saiteja** – [@saiteja7065](https://github.com/saiteja7065)

MIT License
