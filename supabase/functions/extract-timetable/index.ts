// Supabase Edge Function: extract-timetable
// ---------------------------------------------------------------------------
// Optional vision endpoint used by the timetable importer when
// VITE_AI_ENDPOINT points at this function.
//
// Deploy:
//   supabase functions deploy extract-timetable --no-verify-jwt
//   supabase secrets set OPENAI_API_KEY=sk-...
//
// Request  : { image: "data:image/png;base64,...", mimeType, fileName, prompt }
// Response : { sessions: [{ day, start, end, module, class, room }] }
//
// The frontend also supports a prompt/paste/manual fallback, so the app keeps
// working when this function is not deployed.
// ---------------------------------------------------------------------------

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  try {
    const { image, prompt } = await request.json()
    if (!image || !prompt) return json({ error: 'image and prompt are required.' }, 400)

    const apiKey = Deno.env.get('OPENAI_API_KEY')
    if (!apiKey) return json({ error: 'OPENAI_API_KEY is not configured on this project.' }, 500)

    const model = Deno.env.get('OPENAI_VISION_MODEL') ?? 'gpt-4o-mini'
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You extract university timetables from images. Return only valid JSON with a "sessions" array. ' +
              'Each session must have day (Monday-Saturday), start and end in HH:MM 24-hour format, module, class and room.',
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: image } },
            ],
          },
        ],
      }),
    })

    if (!response.ok) {
      const detail = await response.text()
      return json({ error: 'The vision model request failed.', detail }, 502)
    }

    const payload = await response.json()
    const content = payload?.choices?.[0]?.message?.content ?? ''
    const parsed = JSON.parse(content)
    const sessions = Array.isArray(parsed) ? parsed : parsed.sessions ?? parsed.timetable ?? []

    return json({ sessions })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Extraction failed.' }, 500)
  }
})
