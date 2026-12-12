# AgriGrow Cloud Functions

Server-side code for the AgriGrow Farmer Portal. Everything sensitive lives here —
the browser bundle never contains an AI, payment, weather or SMS secret.

## Exported functions

| Function | Type | What it does |
| --- | --- | --- |
| `aiAssistant` | callable | Gemini-backed farming assistant. Refuses pesticide dosing, sends no personal identifiers. |
| `generatePricePrediction` | callable | Fair price from verified `marketPrices` observations. Returns `insufficientData` instead of inventing a number. |
| `generateDemandForecast` | callable | Demand rows from the farmer's real order history. |
| `recommendGovernmentSchemes` | callable | Deterministic eligibility matching; the model only rewrites the explanation. |
| `updateOrderStatus` | callable | Validated order transitions, recomputed totals, audit entry. |
| `verifyPayment` | HTTPS webhook | HMAC-verified payment capture. The only writer of `payments` and `order.paymentStatus`. |
| `assignTransporter` | callable | Verified-partner check, capacity check, server-side re-pricing of every order in the trip. |
| `sendNotification` | callable (admin) | Writes in-app notifications and sends FCM push to farmers who enabled it. |
| `sendTestNotification` | callable | Lets a farmer test push delivery on their own device. |
| `scheduledWeatherCheck` | schedule (6h) | Fetches the district forecast, applies AgriGrow thresholds, stores alerts, notifies farmers. |
| `setUserRole` | callable (admin) | Sets the `role` custom claim. The only way to become an administrator. |
| `revokeSessions` | callable (admin) | Revokes refresh tokens after a security incident. |

## Secrets

```bash
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set PAYMENT_WEBHOOK_SECRET
# optional, when those providers are wired up
firebase functions:secrets:set SMS_PROVIDER_KEY
firebase functions:secrets:set AGMARKNET_API_KEY
```

Optional, non-secret environment values:

```bash
# functions/.env.<project-id>
GEMINI_MODEL=gemini-1.5-flash
```

## Local development

```bash
cd functions
npm install
npm run build          # tsc
npm run serve          # functions + firestore + auth + storage emulators
```

The web app expects functions in `asia-south1` — this is set in
`src/services/ai.ts` and in `setGlobalOptions` here.

## Security notes

- Every callable starts with `requireUid` or `requireAdmin`; administrative access
  is read from the custom claim only, never from a Firestore field.
- `verifyPayment` rejects unsigned calls and treats a missing secret as "not
  configured" (503) rather than accepting an unverified payment.
- Model output is never trusted for numbers: prices, eligibility and money are
  computed from stored records.
- Firestore rules forbid the client from writing `payments`, changing
  `order.paymentStatus`, or promoting their own role.
