import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { defineSecret } from 'firebase-functions/params'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { requireUid, asString } from '../lib/guards.js'

/**
 * aiAssistant — the only place the Gemini key is ever used.
 *
 * The key is a Cloud Functions secret (`firebase functions:secrets:set
 * GEMINI_API_KEY`), never a VITE_ variable. App Check is enforced so a stolen
 * endpoint URL is not enough to burn quota.
 *
 * Behavioural guards:
 *  - the model is told to answer Indian smallholder farming questions only;
 *  - pesticide dose / chemical-mix questions are refused with a referral;
 *  - the farmer's district and crops are given as context, but no personal
 *    identifiers (name, phone, address) are sent to the model.
 */

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY')

const HIGH_RISK_PATTERNS = [
  /dos(e|age)/i,
  /how much (pesticide|insecticide|fungicide|herbicide|chemical)/i,
  /spray (which|what|how much)/i,
  /mix .*(pesticide|insecticide|chemical)/i,
  /(monocrotophos|endosulfan|paraquat|phorate|methyl parathion)/i,
]

const SYSTEM_PROMPT = `You are AgriGrow AI, an agricultural assistant for smallholder farmers in India.
Rules you must never break:
1. Answer only questions about crop cultivation, soil health, irrigation, pest scouting, weather
   interpretation, market prices, government schemes and how to use the AgriGrow portal.
2. Never prescribe a pesticide, insecticide, fungicide or herbicide dose, brand or tank mix.
   Instead, explain what to inspect and refer the farmer to their block agricultural officer or the
   Kisan Call Centre (1800-180-1551).
3. Never invent a market price, a scheme name, an eligibility rule or an application link.
   If you are unsure, say so and say what to check locally.
4. Use short sentences and simple words. The farmer may be reading on a small phone in the field.
5. Reply in the language requested: 'ta' means Tamil, anything else means English.
6. Never ask for or repeat personal data such as phone numbers, bank details or ID numbers.`

export const aiAssistant = onCall(
  {
    region: 'asia-south1',
    enforceAppCheck: true,
    secrets: [GEMINI_API_KEY],
    cors: true,
    timeoutSeconds: 60,
    memory: '256MiB',
  },
  async (request) => {
    requireUid(request)

    const question = asString(request.data?.question, 'question', 1500)
    const language = request.data?.language === 'ta' ? 'ta' : 'en'
    const context = typeof request.data?.context === 'string' ? request.data.context.slice(0, 1000) : '{}'
    // Typed as unknown[] so the type-guard filter below actually narrows the
    // element type; an any[] here leaves `turn` implicitly any in the .map().
    const rawHistory: unknown[] = Array.isArray(request.data?.history) ? request.data.history : []

    const history = rawHistory
      .slice(-8)
      .filter(
        (turn: unknown): turn is { role: string; content: string } =>
          typeof turn === 'object' &&
          turn !== null &&
          'role' in turn &&
          'content' in turn &&
          typeof (turn as { content: unknown }).content === 'string',
      )
      .map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.content.slice(0, 1200) }],
      }))

    const highRisk = HIGH_RISK_PATTERNS.some((pattern) => pattern.test(question))
    if (highRisk) {
      return {
        answer:
          'I cannot advise on pesticide choice, dose or mixing — getting that wrong can damage the crop, ' +
          'harm the person spraying and leave residue in the produce. Tell me what you can see (crop, stage, ' +
          'which part of the plant, how many plants affected) and I will help you work out what to inspect and ' +
          'what to ask your block agricultural officer or the Kisan Call Centre on 1800-180-1551.',
        fromModel: true,
        highRisk: true,
      }
    }

    let apiKey: string
    try {
      apiKey = GEMINI_API_KEY.value()
    } catch {
      throw new HttpsError(
        'failed-precondition',
        'GEMINI_API_KEY is not configured. The portal will answer from its offline knowledge base.',
      )
    }

    try {
      const client = new GoogleGenerativeAI(apiKey)
      const model = client.getGenerativeModel({
        model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
        systemInstruction: `${SYSTEM_PROMPT}\n\nFarmer context (no personal identifiers): ${context}\nReply language: ${
          language === 'ta' ? 'Tamil (தமிழ்)' : 'English'
        }.`,
      })

      const chat = model.startChat({ history })
      const result = await chat.sendMessage(question)
      const answer = result.response.text()?.trim()

      if (!answer) {
        throw new HttpsError('internal', 'The model returned an empty answer.')
      }

      return { answer, fromModel: true, highRisk: false }
    } catch (error) {
      console.error('[aiAssistant] Gemini call failed:', error)
      // The client falls back to its offline knowledge base on any error.
      throw new HttpsError('unavailable', 'The AI assistant is temporarily unavailable.')
    }
  },
)
