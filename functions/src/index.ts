import { initializeApp } from 'firebase-admin/app'
import { setGlobalOptions } from 'firebase-functions/v2'

/**
 * AgriGrow – Farmer Portal :: Cloud Functions entry point
 *
 * Everything sensitive lives here, not in the browser bundle:
 *   - Gemini API key          → GEMINI_API_KEY (secret)
 *   - payment webhook secret  → PAYMENT_WEBHOOK_SECRET (secret)
 *   - weather/AGMARKNET/SMS   → provider secrets (see README)
 *
 * Set secrets with:
 *   firebase functions:secrets:set GEMINI_API_KEY
 *   firebase functions:secrets:set PAYMENT_WEBHOOK_SECRET
 */

initializeApp()

setGlobalOptions({
  region: 'asia-south1',
  maxInstances: 40,
  concurrency: 40,
})

export { aiAssistant } from './ai/assistant.js'
export { generatePricePrediction, generateDemandForecast } from './ai/pricing.js'
export { recommendGovernmentSchemes } from './ai/schemeRecommendations.js'
export { updateOrderStatus } from './orders/updateStatus.js'
export { verifyPayment } from './payments/verifyPayment.js'
export { assignTransporter } from './logistics/assignTransporter.js'
export { sendNotification, sendTestNotification, notifyFarmer } from './notifications/send.js'
export { scheduledWeatherCheck } from './scheduled/weatherCheck.js'
export { setUserRole, revokeSessions } from './admin/setRole.js'
