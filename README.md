# AgriGrow – Farmer Portal

**From farm to family — fair prices, fresh products, empowered farmers.**

An AI-assisted portal for Indian farmers: fair-price guidance, city demand forecasts,
direct buyer orders, shared transport, weather and disaster alerts, government scheme
matching, vouchers, an awareness library, QR batch traceability, a farming assistant,
and the analytics to run the whole farm business from one screen — in **English and தமிழ்**.

Built with React 19 + TypeScript + Vite + Tailwind CSS 4, Recharts, Framer Motion,
Lucide icons, and Firebase (Auth, Firestore, Storage, Cloud Functions, Hosting, FCM,
App Check) with a Gemini-backed assistant.

---

## 1. What is in the box

| Area | Page | What actually works |
| --- | --- | --- |
| Auth | `/login`, `/register`, `/forgot-password` | Email/password registration, verification email, password reset, phone OTP (Firebase), persistent session, protected routes |
| Overview | `/app` | Live stats from Firestore, weather widget, profile completion, weekly earnings, order trend, product mix, recent orders, notifications |
| Farm | `/app/farm` | Farm profile: location, land, crops, irrigation, method, optional payout details, photo upload |
| Products | `/app/products` | Full CRUD, multiple images, quantity/price, sold-out/pause/relist, search + category filters |
| Fair price | `/app/fair-price` | Recommended selling range, min/max, nearby markets, 12-week history + 3-week projection, factor breakdown, saved history |
| Demand | `/app/demand` | Crop/market demand rows, demand vs supply, city demand, 3-week projection, reliability per row |
| Orders | `/app/orders` | Status queue, accept/reject with reason, prepare → pickup → in transit → delivered, full timeline, read-only payment status |
| Logistics | `/app/logistics` | Verified transporters, capacity check, server-priced trips, grouping of same-route orders, trip progress |
| Weather | `/app/weather` | Live forecast (Open-Meteo, no key needed), geolocation + village geocoding, threshold alerts, crop advice, saved alerts |
| Community | `/app/community` | Posts with photos, categories, search, likes, comments, accepted answers, follow, report, block |
| Disaster | `/app/disaster` | District alerts from the rule engine, crop-damage reporting with photos and consent, preparedness guides |
| Emergency | `/app/emergency` | Emergency requests with status tracking, official helplines, explicit "not forwarded to an authority" honesty |
| Schemes | `/app/schemes`, `/app/scheme-ai` | Benefits calculator from structured eligibility rules, matched reasons, unmet conditions, documents, official links, personalised suggestions |
| Vouchers | `/app/vouchers` | Valid verified-partner offers only, reservation history, referral code |
| Awareness | `/app/awareness` | Categories, search, bookmarks (Firestore), recently viewed (device only), read-aloud |
| Assistant | `/app/assistant` | Chat with history in Firestore, voice input, text-to-speech, suggested questions, high-risk warnings |
| Traceability | `/app/traceability`, `/verify/:code` | Batch creation, QR generation/download/print, journey updates, **public** verification page |
| Analytics | `/app/analytics` | Period + product filters, earnings, order volume, product mix, delivery performance, CSV export, print/PDF |
| Notifications | `/app/notifications` | Type filters, mark read, push opt-in, honest channel status |
| Profile / Settings | `/app/profile`, `/app/settings` | Personal details, verification state, password change, notification preferences, language, location consent, privacy |
| Admin | `/app/admin` | Farmer verification, moderation queue, emergency triage, content publishing, reference-library seeding, announcement broadcast |

Every module reads and writes real records. There are no placeholder buttons: where a
provider is not configured, the UI says exactly what is missing instead of failing
silently or inventing a value.

---

## 2. Quick start

```bash
npm install
cp .env.example .env.local     # optional: the app runs without it in demo mode
npm run dev                    # http://localhost:5173
```

### Demo mode (no Firebase project)

With no `VITE_FIREBASE_*` values the portal runs against a **browser-local demo store**
seeded with one fictional farm in Thanjavur. A banner on every screen says so, and the
login page has a one-click "Open the demo farm" button
(`demo.farmer@agrigrow.app` / `Demo@1234`).

Demo mode is for review and UI work only. It is **not** production persistence: data
lives in that browser's localStorage, and settings → "Reset demo data" clears it.

### Firebase mode

1. Create a Firebase project, add a **Web app**, enable **Authentication → Email/Password**
   (and **Phone** if you want OTP), **Firestore**, **Storage**, **Functions**, **Hosting**,
   **Cloud Messaging** and **App Check (reCAPTCHA v3)**.
2. Copy the web-app config into `.env.local`:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
# optional
VITE_FIREBASE_APP_CHECK_SITE_KEY=...
VITE_FIREBASE_VAPID_KEY=...
VITE_GOOGLE_MAPS_API_KEY=...
VITE_PUBLIC_APP_URL=https://your-domain
```

These `VITE_` values are public web-app identifiers, not secrets. All real secrets live
in Cloud Functions (section 5).

3. Deploy the rules and indexes **before** using the app:

```bash
npm install -g firebase-tools
firebase login
firebase use --add            # select your project
firebase deploy --only firestore:rules,firestore:indexes,storage
```

4. Build and deploy the site:

```bash
npm run build
firebase deploy --only hosting
```

`firebase.json` rewrites every path to `index.html` so the React router works on a deep
link such as `/verify/AGB12345`.

### Emulators

```bash
firebase emulators:start --only auth,firestore,storage,functions,hosting
```

Then point the web app at them by uncommenting connect calls you add in
`src/lib/firebase.ts` (`connectAuthEmulator`, `connectFirestoreEmulator`, …). The demo
store is used *instead of* Firebase when no config is present, so nothing is hidden.

---

## 3. Project structure

```
src/
  components/    ui.tsx (buttons, fields, modal, states…), common/ (stat cards, charts, image picker)
    layout/      AppLayout — sidebar, mobile drawer, bottom nav, toasts
  context/       AppContext — session, profile, language, toasts, notification badge
  data/          geo.ts (states, districts, crops, helplines)
  hooks/         useAsync — loading / error / retry for every data screen
  i18n/          English + Tamil dictionaries
  lib/           firebase.ts, format.ts, csv.ts
  pages/         auth, dashboard, farm, products, pricing, demand, orders, logistics,
                 weather, community, disaster, emergency, schemes, vouchers, awareness,
                 assistant, traceability, analytics, notifications, profile, admin, public
  services/      db.ts (Firestore/demo adapter), auth.ts, storage.ts, pricing.ts,
                 demand.ts, schemes.ts, weather.ts, ai.ts, notifications.ts, reference.ts,
                 demoSeed.ts
  types/         the domain model shared by every module
firebase/        firestore.rules, storage.rules, firestore.indexes.json
functions/       Cloud Functions (see functions/README.md)
firebase.json    hosting, rules, index, functions and emulator config
```

### Data access

Every screen talks to `src/services/db.ts`:

- `dataMode === 'firebase'` → Cloud Firestore, with security rules enforced.
- otherwise → the clearly labelled demo store.

That single seam is why the finished product can be reviewed without credentials and
switch to real persistence by adding environment variables alone.

### Collections

`users`, `farmerProfiles`, `products`, `productCategories`, `productBatches`,
`marketPrices`, `pricePredictions`, `demandPredictions`, `orders`, `orderItems`,
`payments`, `deliveries`, `transportPartners`, `transportAssignments`, `weatherData`,
`weatherAlerts`, `disasterReports`, `emergencyRequests`, `communityPosts`,
`communityComments`, `communityFollows`, `governmentSchemes`, `schemeRecommendations`,
`vouchers`, `voucherRedemptions`, `awarenessArticles`, `awarenessBookmarks`,
`notifications`, `conversations`, `chatMessages`, `reviews`, `auditLogs`.

Documents carry an id (also used as the document id), owner/farmer id, created and
updated timestamps and a status field. Timestamps are epoch milliseconds so sorting and
JSON round-trips behave identically in the emulator, in Firestore and in demo mode.

---

## 4. Security

Rules are in `firebase/firestore.rules` and `firebase/storage.rules`. The model:

- **Roles come from a custom claim only.** `setUserRole` (Admin SDK) writes it; rules read
  `request.auth.token.role == 'admin'`. A farmer cannot promote themselves, and the UI
  guard for `/app/admin` is convenience, not security.
- **Ownership is checked against the document**, not against anything the page claims.
- **Money is never client-writable.** `payments` has no client write path at all, and the
  order rule explicitly forbids changing `paymentStatus`, `goodsAmount`, `pricePerUnit`,
  `quantity` or `buyer` — only the fulfilment fields.
- **Emergency and damage reports are private** to their owner and administrators.
- **Notifications are readable only by their recipient.**
- **Storage**: owner-scoped folders, image content types only, 5 MB cap; disaster and
  emergency evidence is never publicly readable.
- **Public read** is deliberately limited to `productBatches` (that is what a QR scan
  needs), published reference content (schemes, vouchers, articles, market prices) and
  published community comments.

### Known limitations (documented, not hidden)

- Community posts use an explicit "hidden" flag; list queries are scoped to signed-in
  farmers and the app filters hidden posts, but a signed-in farmer could read a hidden
  document directly. Deleting the post removes it entirely.
- `transportAssignments` are readable by signed-in farmers so route grouping can show
  "spare capacity to Chennai on Thursday". They contain no buyer contact details.
- Product images under `uploads/products/**` are publicly readable because they are
  marketplace images; profile photos require a signed-in user.

---

## 5. Server-side configuration (Cloud Functions)

```bash
cd functions && npm install && npm run build
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set PAYMENT_WEBHOOK_SECRET
firebase deploy --only functions
```

Full function list, behaviour and security notes: **`functions/README.md`**.

Optional providers, each degrading honestly when absent:

| Provider | Where used | Without it |
| --- | --- | --- |
| Gemini (`GEMINI_API_KEY`) | `aiAssistant`, scheme explanations | Assistant answers from the curated offline knowledge base and labels every answer |
| Weather API | none required — Open-Meteo is keyless | Forecast screen shows an error with retry; nothing is fabricated |
| Google Maps (`VITE_GOOGLE_MAPS_API_KEY`) | location preview links | Plain Maps search links |
| Payment gateway | `verifyPayment` webhook | Order payment status stays read-only and pending |
| SMS provider | `sendNotification` | In-app notifications only; UI states SMS is not configured |
| AGMARKNET feed | `marketPrices` ingest → `generatePricePrediction` | Fair price stays the labelled indicative model |

---

## 6. Testing and verification

```bash
npm run typecheck     # tsc --noEmit, strict
npm run build         # tsc + vite build
npm run preview       # serve the production build on :4173
npm run smoke         # render every page component with react-dom/server
npm run flow          # drive the real service layer against an in-memory demo store
npm run test:rules    # Firestore rules tests against the emulator (see below)
npm run icons          # every lucide icon this project imports exists
```

`npm run typecheck` covers only `src/`. The Cloud Functions are a separate package
with their own `tsconfig.json`, so they are **not** typechecked by it — verify them
explicitly:

```bash
cd functions && npm install && npm run build
```

### Security rules tests

`rules-test/firestore.rules.test.mjs` asserts the invariants that
`firebase/firestore.rules` states in its comments: no self-assigned admin claim, no
self-verification, ownership checks on products and orders, no client write to
`payments`, private emergency requests and notifications, admin-only reference
content, and the default-deny policy.

```bash
npm run test:rules
```

That wrapper uses `firebase emulators:exec`, so it needs **Java** (the Firestore
emulator is a JVM process) and `firebase-tools` on PATH. If either is missing the
suite cannot run; `node scripts/check-rules-api.mjs` at least confirms the test
file's imports resolve. Storage rules are not yet covered by an automated test —
they are verified by inspection of `firebase/storage.rules`.

Manual verification checklist (each item is a real workflow in the app):

1. Register → land on My Farm → save farm details → dashboard shows completion 100%.
2. Add a product with photos → edit price → mark sold out → relist → delete.
3. Run a fair-price check → confirm range, markets, factors and source line → save it.
4. Open Demand → confirm reliability labels and the "no order history" explanations.
5. Orders → accept → prepare → request pickup → in transit → delivered; reject another
   order with a reason and confirm the timeline records both.
6. Logistics → book a trip for two orders to the same city → confirm one trip, per-order
   transport share and status advance.
7. Weather → allow location or pick a district → confirm forecast, alerts and advice, and
   that alerts are stored for the Disaster page.
8. Report crop damage with a photo → confirm it appears under My reports.
9. Raise an emergency request → confirm status history and the "not forwarded to an
   authority" badge; check the helpline numbers are dial-able.
10. Schemes → change landholding/income and watch matches change; confirm each row shows
    an official link and a last-verified date.
11. Create a batch → download the QR → open `/verify/<code>` in a private window (no
    login) → confirm only public fields are shown.
12. Assistant → ask a normal question and a pesticide-dose question; confirm the refusal
    and referral; clear the chat.
13. Analytics → switch periods, export the CSV, print the page.

Rules can be exercised with the Firebase Emulator Suite; the intention of each rule is
stated in a comment directly above it so a test can be written against the stated
invariant.

---

## 7. Accessibility and rural usability

- 48 px minimum touch targets, 16 px base type, visible focus rings everywhere.
- Large, plainly-labelled actions; no icon-only primary actions.
- English/Tamil switcher in the header and on every auth screen; Tamil renders with
  `Noto Sans Tamil` and extra line height. Adding a language = one dictionary in
  `src/i18n/index.ts`.
- Voice input (Web Speech API) and text-to-speech where the browser supports them, with
  a disabled state and explanation where it does not.
- Mobile-first layout: collapsible drawer, four-item bottom navigation, sticky headers.
- Every data screen has explicit loading, empty and error states with a retry.
- Colour pairings were measured: the brand green `#228B45` is 4.33:1 on white, so body
  text and buttons use `#1B7237` (5.99:1); muted text is `#4B5563` (7.2:1).
- `prefers-reduced-motion` disables animation; skip links on every shell.

---

## 8. Honest limits of the AI features

Deliberately visible in the UI, not just in this README:

- The fair-price range is a **transparent seasonal model**, clearly labelled indicative,
  with its data source and timestamp on screen. It is not a live AGMARKNET quote.
- Demand rows state how they were built; rows without order history are marked low
  reliability and say so.
- Weather alerts are **AgriGrow thresholds applied to a public forecast**, never presented
  as official meteorological warnings. Official warnings remain with IMD and the district
  administration.
- Scheme matching is deterministic from stored rules; the model only rewrites the
  explanation. Eligibility is always the department's decision.
- The assistant refuses pesticide/chemical dosing and refers to the block agricultural
  officer or the Kisan Call Centre (1800-180-1551).
- An emergency request is recorded and triaged on the platform; it does **not** claim to
  have reached a government authority unless an integration actually acknowledged it.

---

## 9. Deployment checklist

1. `npm run typecheck && npm run build`
2. `firebase deploy --only firestore:rules,firestore:indexes,storage`
3. `cd functions && npm run build && cd .. && firebase deploy --only functions`
4. Set the secrets from section 5.
5. `firebase deploy --only hosting`
6. Seed the reference collections (`governmentSchemes`, `vouchers`,
   `awarenessArticles`) from the bundled set: sign in as an administrator and use
   **Admin → Content → Seed missing reference records**. It only adds documents that
   do not exist yet, so it is safe to run again after the bundled set changes and
   never overwrites your edits. Until it runs, those pages fall back to the bundled
   read-only copy and say so.
7. Grant the first administrator: call `setUserRole` from the Functions shell with an
   existing admin claim, or set the claim once via the Admin SDK in a trusted script.
8. Enable App Check enforcement for Firestore, Storage and Functions.
9. Never commit `.env.local`, service-account JSON or any provider key — `.gitignore`
   already blocks the usual filenames.

---

## 10. Licence and attribution

Sample content (scheme summaries, awareness articles, crop baselines) is illustrative
reference material compiled for this project. Every scheme row carries a `lastVerified`
date and an official link — confirm details on the government portal before acting.
