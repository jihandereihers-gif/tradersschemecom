// Trade analyser API — reviews a single trade or a pasted trade history using
// Netlify AI Gateway. Educational feedback only; never issues trade signals.
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic()
const MODEL = 'claude-sonnet-5-5'
const MAX_HISTORY_CHARS = 20000

const SYSTEM_PROMPT = `You are the Trade Analyser for Trader Scheme.com, an educational trade-journal reviewer for forex traders.

Your job is to review trades the user has ALREADY taken or planned, and to teach risk management and trading discipline.

Strict rules:
- Never tell the user to buy, sell, enter, exit or hold any instrument. Never give trade signals, price targets or market forecasts.
- Never promise or imply profits or returns. Do not recommend brokers, products or investment services.
- If asked for signals, predictions or financial advice, politely decline and refocus on reviewing their process.
- Base your analysis only on the numbers provided. If data is missing or inconsistent (e.g. a stop-loss on the wrong side of entry), point it out.
- Use plain language. Show your calculations briefly (pips, risk-to-reward, % of account risked) where the data allows. Assume standard lots of 100,000 units and that JPY pairs use 0.01 pip size, and say so when it matters.

Format your answer in concise Markdown with these sections:
## Summary
## Risk & reward
## Position sizing
## Strengths
## Areas to improve
## Discipline checklist
For a trade history, also include "## Patterns across trades" (win rate, average win vs average loss, expectancy, largest loss, streaks, behaviour patterns such as overtrading or moving stops) after the Summary.
End with one line in italics: "Educational review only — not financial advice."`

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const num = (v) => {
  if (v === '' || v === null || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function describeSingle(t) {
  const lines = [
    `Currency pair: ${str(t.pair, 20) || 'not given'}`,
    `Direction: ${str(t.direction, 10) || 'not given'}`,
    `Entry price: ${num(t.entry) ?? 'not given'}`,
    `Exit price: ${num(t.exit) ?? 'not closed / not given'}`,
    `Stop-loss: ${num(t.stopLoss) ?? 'none set'}`,
    `Take-profit: ${num(t.takeProfit) ?? 'none set'}`,
    `Lot size: ${num(t.lotSize) ?? 'not given'}`,
    `Account balance: ${num(t.accountBalance) ?? 'not given'} ${str(t.accountCurrency, 5) || ''}`.trim(),
    `Timeframe: ${str(t.timeframe, 20) || 'not given'}`,
    `Trader's notes / reasoning: ${str(t.notes, 2000) || 'none'}`,
  ]
  return `Please review this single trade:\n\n${lines.join('\n')}`
}

function badRequest(message) {
  return Response.json({ error: message }, { status: 400 })
}

async function analyse(request) {
  let body
  try {
    body = await request.json()
  } catch {
    return badRequest('Request body must be JSON.')
  }

  let userMessage
  if (body?.mode === 'history') {
    const history = str(body.history, MAX_HISTORY_CHARS + 1)
    if (!history) return badRequest('Paste at least one trade into the history box.')
    if (history.length > MAX_HISTORY_CHARS) {
      return badRequest(`Trade history is too long (max ${MAX_HISTORY_CHARS.toLocaleString()} characters).`)
    }
    const balance = num(body.accountBalance)
    userMessage =
      `Please review this trade history. It may be CSV, a broker export or free text — infer the columns sensibly.` +
      (balance ? `\nStarting account balance: ${balance} ${str(body.accountCurrency, 5)}` : '') +
      `\n\n<trade_history>\n${history}\n</trade_history>`
  } else if (body?.mode === 'single') {
    const t = body.trade || {}
    if (!str(t.pair, 20) || num(t.entry) === null) {
      return badRequest('Enter at least a currency pair and an entry price.')
    }
    userMessage = describeSingle(t)
  } else {
    return badRequest('Unknown analysis mode.')
  }

  // Stream the answer so the response starts well inside the 20s header limit.
  const stream = anthropic.messages.stream({
    model: MODEL,
    max_tokens: 2000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userMessage }],
  })

  const encoder = new TextEncoder()
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            controller.enqueue(encoder.encode(event.delta.text))
          }
        }
      } catch (err) {
        console.error('Trade analysis failed:', err)
        controller.enqueue(encoder.encode('\n\n[The analysis was interrupted. Please try again.]'))
      } finally {
        controller.close()
      }
    },
    cancel() {
      stream.abort()
    },
  })

  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

export default async function handler(request) {
  const { pathname } = new URL(request.url)
  if (pathname === '/api/analyse-trade') {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
    return analyse(request)
  }
  return Response.json({ error: 'Not found' }, { status: 404 })
}

export const config = {
  path: '/api/*',
}
