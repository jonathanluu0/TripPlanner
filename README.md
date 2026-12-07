# Group Trip Planner

A friendly web app to organize group trips: who's going, who rides in which car, who sleeps where, and who owes what.

Built with **React 18 + TypeScript + Mantine UI + Vite**.

## Features

### Feature 1: Cars & Sleeping arrangements
Drag-and-drop interface to assign attendees to cars (driver/passenger roles) and sleeping spots (bedroom/couch/airbed). One person per car assignment, one spot per person. Seat counters and capacity warnings included.

### Feature 2: Receipt upload & parsing
Upload photos of receipts. Claude vision (via a server function) or tesseract.js extracts: merchant, date, line items, tax, tip, fees, and total. Then review, edit, and confirm the data before splitting the expense.

### Feature 3: Expense tracking & settlement
Split receipts evenly among attendees. See running balances and a minimal settlement list (who pays whom). Only confirmed receipts count toward balances.

## Quick start

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
# Clone and install
npm install

# Create .env with your settings
# (see Environment variables below)

# Start dev server
npm run dev
```

Open http://localhost:5173 (Vite default) and create a trip.

### Build for production

```bash
npm run build
npm run preview  # test production build locally
```

## Environment variables

Create a `.env` file in the project root (it is git-ignored) with:

```bash
# Where trips are stored: 'local' (default, this browser only) | 'supabase'
VITE_BACKEND=supabase

# Supabase project (only needed when VITE_BACKEND=supabase)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...

# Receipt parser: 'tesseract' (default, in-browser OCR) | 'claude' (Edge Function) | 'manual'
VITE_RECEIPT_PARSER=tesseract

# Clean up receipt photos before OCR (grayscale, resize, contrast, deskew, crop): 'on' (default) | 'off'
VITE_RECEIPT_PREPROCESS=on

# The receipt Edge Function; enables "Improve with AI" (see the parse-receipt README)
VITE_RECEIPT_API_URL=https://your-project.supabase.co/functions/v1/parse-receipt
```

The same variables go in Vercel → Project Settings → Environment Variables for deploys.

## Folder layout

```
.
├── src/
│   ├── main.tsx                    # React entry point
│   ├── App.tsx                     # Router & layout
│   ├── theme.ts                    # Mantine theme (colors, shadows)
│   ├── types.ts                    # TypeScript interfaces (Trip, Receipt, etc.)
│   ├── lib/
│   │   ├── money.ts                # Format cents, parse currency, split evenly
│   │   ├── ids.ts                  # nanoid utilities
│   │   ├── colors.ts               # Hash-based member avatar colors
│   │   └── settle.ts               # Settlement algorithm (who pays whom)
│   ├── store/
│   │   └── tripStore.ts            # Zustand state (trip mutations, persistence)
│   ├── backend/
│   │   ├── repository.ts           # TripRepository interface
│   │   ├── localRepository.ts      # In-memory/localStorage adapter
│   │   ├── supabaseRepository.ts   # Supabase adapter (RLS, realtime)
│   │   └── index.ts                # Factory to select backend
│   ├── components/
│   │   ├── AppLayout.tsx           # Mantine AppShell wrapper
│   │   ├── MemberAvatar.tsx        # Colored avatar chip
│   │   ├── MemberChip.tsx          # Draggable member pill
│   │   └── ...
│   ├── pages/
│   │   ├── HomePage.tsx            # /: trips list, create, join
│   │   ├── TripPage.tsx            # /trip/:tripId shell
│   │   ├── JoinPage.tsx            # /join/:code
│   │   └── NotFoundPage.tsx
│   └── features/
│       ├── people/
│       │   └── PeoplePanel.tsx     # Tab: attendees, invite link/code
│       ├── logistics/
│       │   ├── LogisticsBoard.tsx  # Tab: cars + sleeping spots
│       │   ├── CarCard.tsx         # Car with drivers/passengers drop zones
│       │   ├── SleepingCard.tsx    # Sleeping spot with occupants
│       │   ├── AttendeePool.tsx    # Sticky pool of unassigned members
│       │   ├── DropZone.tsx        # @dnd-kit drop target
│       │   └── DetailsInputs.tsx   # Name, capacity, kind controls
│       └── receipts/
│           ├── ReceiptsPanel.tsx   # Tab: receipts list, upload, balances
│           ├── ReceiptUpload.tsx   # Dropzone, camera, upload UX
│           ├── ReviewModal.tsx     # Parse review & edit modal
│           ├── ItemsTable.tsx      # Receipt items table with edit controls
│           ├── SplitControls.tsx   # Split count, participant selector
│           ├── BalancesCard.tsx    # Summary card with settlement list
│           └── parsers/
│               ├── index.ts        # Parser interface & factory
│               ├── tesseract.ts    # OCR + regex parser (client)
│               ├── claude.ts       # POST to server function (recommended)
│               ├── manual.ts       # Empty form (manual entry)
│               └── heuristics.ts   # Regex helpers
├── docs/
│   ├── DESIGN.md                   # Full spec (stack, screens, data model, features)
│   └── BACKEND_OPTIONS.md          # Backend decision guide & setup
├── supabase/                       # Database (see supabase/README.md)
│   ├── schemas/                    # Source of truth: one file per table / function
│   ├── migrations/                 # Timestamped changes applied to Supabase
│   └── tests/                      # pgTAP security tests
├── server/
│   └── parse-receipt/
│       ├── index.ts                # Deno Edge Function (Claude vision)
│       └── README.md               # Deploy & test instructions
├── README.md                        # This file
├── package.json
├── tsconfig.json
├── vite.config.ts
└── index.html
```

## Backend options

The app is pluggable: start with **Local** (offline, zero setup) and migrate to **Supabase** (recommended, realtime + RLS) later.

See **[docs/BACKEND_OPTIONS.md](docs/BACKEND_OPTIONS.md)** for detailed comparison:
- **A. Supabase (recommended):** Magic-link auth, RLS, realtime, free tier
- **B. Firebase:** Firestore, Google auth, generous free tier
- **C. Custom:** Full control, Node/Hono + Postgres, you host it
- **D. Local / PocketBase:** Zero backend, share via link, offline-first

## Receipt parsing

Three parsers available; configure via `VITE_RECEIPT_PARSER`:

1. **tesseract.js** (default): OCR in browser, ~70–80% accuracy, free, slow (5–30s)
2. **Claude vision** (recommended): Server function to Anthropic, 95%+ accuracy, ~$0.01/receipt
3. **Manual**: Empty form for hand entry

See **[docs/BACKEND_OPTIONS.md § Receipt Parsing Backends](docs/BACKEND_OPTIONS.md#receipt-parsing-backends)** for details and cost estimates.

## Development

### Scripts

```bash
npm run dev        # Start Vite dev server
npm run build      # Build for production
npm run preview    # Preview production build
npm run lint       # (if configured)
npm run type-check # (if configured)
```

### Design decisions

- **Zustand + persist:** Minimalist state; survives page reload for offline work.
- **TripRepository interface:** Swap backends without app code changes (SupabaseRepository, FirebaseRepository, LocalRepository).
- **Integer cents:** No floating-point rounding errors in money calculations.
- **Stable avatar colors:** Hash of member ID → same color everywhere.

### Key files to start with

1. **[src/types.ts](src/types.ts):** Data model (Trip, Member, Receipt, etc.)
2. **[src/store/tripStore.ts](src/store/tripStore.ts):** All mutations (Zustand)
3. **[src/backend/repository.ts](src/backend/repository.ts):** Backend interface
4. **[docs/DESIGN.md](docs/DESIGN.md):** Full spec

## Deployment

### Frontend (Supabase + Vercel / Netlify)

```bash
# Build
npm run build

# Deploy to Vercel
vercel --prod

# Or Netlify
netlify deploy --prod --dir=dist
```

### Backend (Supabase)

See **[server/parse-receipt/README.md](server/parse-receipt/README.md)** for Edge Function deployment.

## Architecture

**Frontend state:** Zustand (app/store/tripStore.ts) is the single source of truth.

**Persistence:** LocalRepository writes to localStorage; SupabaseRepository syncs via Postgres + RLS + realtime channels.

**Realtime:** Supabase realtime listeners auto-sync to Zustand on changes; Firebase listeners do the same.

**Offline:** App works offline with Local backend; switch to Supabase to enable sharing.

## License

(Add your license here)

## Contributing

(Add contribution guidelines here)

## Deploying the MVP (Supabase + Vercel)

Guest mode: every visitor gets an anonymous Supabase account, so friends join with
an invite code without signing up. Google sign-in is optional on top of that, and
upgrades a guest in place — same user id, same trips.

**1. Supabase**

1. Create a project at [supabase.com](https://supabase.com) (free tier is fine).
2. Authentication → Sign In / Providers → enable **Allow anonymous sign-ins**.
3. Apply the database: `npx supabase link --project-ref <ref>` then `npx supabase db push`
   (or paste `supabase/migrations/*.sql` into the SQL Editor in order). See [supabase/README.md](supabase/README.md).
4. Project Settings → API Keys → copy the **Project URL** and **publishable key**.

**2. Run it locally against Supabase**

```
VITE_BACKEND=supabase
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...      # or the legacy anon key
```

`npm run dev`, create a trip, then open the invite link in a private window to test joining.

**3. Vercel**

1. [vercel.com](https://vercel.com) → Add New → Project → import this repo (Vite is detected automatically).
2. Add the same three environment variables.
3. Deploy, then add the deployed URL in Supabase under Authentication → URL Configuration.

`vercel.json` rewrites every path to `index.html` so invite links like `/join/K7Q2MX` work.
Vercel bakes `VITE_*` variables in at build time, so adding or changing one needs a
redeploy — not just a page refresh.

**4. Google sign-in (optional, recommended)**

Without it the app still works; see the guest-mode limits below for what it fixes.

1. **Google Cloud** → [console.cloud.google.com](https://console.cloud.google.com) → APIs &
   Services → Credentials → Create Credentials → OAuth client ID → *Web application*.
   Under **Authorized redirect URIs** add only Supabase's callback:

   ```
   https://<ref>.supabase.co/auth/v1/callback
   ```

   Copy the client ID and client secret.

2. **Supabase** → Authentication → Sign In / Providers → **Google**: enable it and paste
   the client ID and secret.

3. **Same page, enable manual linking.** This is the setting that makes a guest's trips
   survive signing in: `linkIdentity` attaches Google to the anonymous account already in
   the browser instead of creating a second one. Without it, signing in silently starts a
   fresh account and the guest's trips become unreachable.

4. **Authentication → URL Configuration** → add both origins to **Redirect URLs**:

   ```
   http://localhost:5173/**
   https://<your-project>.vercel.app/**
   ```

   Set **Site URL** to the Vercel URL. The app redirects to `/auth/callback`, which the
   SPA rewrite in `vercel.json` already serves.

Nothing to add to `.env` — the app offers Google sign-in whenever the provider is enabled
on the Supabase side.

**What signing in changes**

| | Guest | Signed in with Google |
|---|---|---|
| Where the account lives | This browser's storage | Supabase, reachable anywhere |
| Clearing site data | Trips become unreachable | Sign back in, trips are there |
| Same trips on your phone | No | Yes |
| Joining with an invite code | Yes | Yes |

**Guest-mode limits**

- A guest identity lives in one browser. If you still have the invite code you can rejoin
  the trip from a new browser as a new person — but the code is only shown *inside* the
  trip, so losing the browser usually means losing the way back in. Trip-creator rights
  (currently the only account that can delete a trip) don't transfer either.
- Anyone with the invite code can join the trip — that's the intended trade-off for an MVP.
- Linking fails if that Google account is already attached to a different guest (you linked
  on your laptop, then tried again from a phone's guest session). The app detects this and
  offers to sign in as the existing account instead, leaving the phone's guest trips behind.

## Links

- [Full design spec](docs/DESIGN.md)
- [Backend comparison](docs/BACKEND_OPTIONS.md)
- [Supabase database](supabase/README.md)
- [Receipt parser deployment](server/parse-receipt/README.md)
