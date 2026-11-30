import { AI_PROMPT_TEMPLATE, DAYS } from './constants'
import { normalize } from './utils'
import { readFileAsDataURL } from './utils'

const DAY_NAMES = {
  monday: 'Monday', mon: 'Monday', lundi: 'Monday', lun: 'Monday',
  tuesday: 'Tuesday', tue: 'Tuesday', tues: 'Tuesday', mardi: 'Tuesday', mar: 'Tuesday',
  wednesday: 'Wednesday', wed: 'Wednesday', mercredi: 'Wednesday', mer: 'Wednesday',
  thursday: 'Thursday', thu: 'Thursday', thurs: 'Thursday', jeudi: 'Thursday', jeu: 'Thursday',
  friday: 'Friday', fri: 'Friday', vendredi: 'Friday', ven: 'Friday',
  saturday: 'Saturday', sat: 'Saturday', samedi: 'Saturday', sam: 'Saturday',
  sunday: 'Sunday', sun: 'Sunday', dimanche: 'Sunday', dim: 'Sunday',
}

export const SAMPLE_TIMETABLE_ROWS = [
  { day: 'Monday', start: '08:30', end: '10:00', module: 'Développement Web Avancé', class: 'GI-3A', room: 'Labo Informatique 1' },
  { day: 'Monday', start: '10:15', end: '11:45', module: 'Bases de Données Avancées', class: 'GI-3A', room: 'Salle B07' },
  { day: 'Tuesday', start: '13:30', end: '15:00', module: 'Intelligence Artificielle', class: 'GI-3A', room: 'Amphi A' },
  { day: 'Wednesday', start: '08:30', end: '10:00', module: 'Génie Logiciel', class: 'GI-3A', room: 'Salle A12' },
  { day: 'Thursday', start: '10:15', end: '11:45', module: 'Réseaux & Sécurité', class: 'GI-3A', room: 'Labo Réseaux' },
]

export function buildTimetablePrompt({ institution, classes = [], modules = [] } = {}) {
  const classLines = classes.length
    ? `\nKnown classes:\n${classes.map((klass) => `- ${klass.code} — ${klass.name}`).join('\n')}`
    : ''
  const moduleLines = modules.length
    ? `\nKnown modules:\n${modules.map((module) => `- ${module.code} — ${module.name}`).join('\n')}`
    : ''
  return `${AI_PROMPT_TEMPLATE}\n\nInstitution: ${institution?.name ?? 'ISSA Casablanca'} (${institution?.academic_year ?? '2026–2027'}).${classLines}${moduleLines}`
}

function extractJson(text) {
  const raw = String(text ?? '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  if (!raw) throw new Error('Paste the JSON returned by the assistant.')
  try {
    return JSON.parse(raw)
  } catch {
    const start = raw.indexOf('{')
    const end = raw.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1))
      } catch {
        /* fall through */
      }
    }
    throw new Error('That does not look like valid JSON. Ask the assistant to return only the JSON object.')
  }
}

export function parseTimetableJson(text) {
  const payload = extractJson(text)
  const rows = Array.isArray(payload) ? payload : payload.sessions ?? payload.timetable ?? []
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('No sessions were found in that JSON.')
  }
  return rows.map((row) => ({
    day: row.day ?? row.jour ?? '',
    start: row.start ?? row.start_time ?? row.from ?? '',
    end: row.end ?? row.end_time ?? row.to ?? '',
    module: row.module ?? row.module_name ?? row.subject ?? '',
    class: row.class ?? row.class_code ?? row.classe ?? '',
    room: row.room ?? row.salle ?? '',
  }))
}

/**
 * Parse a pasted plain-text timetable, one slot per line.
 * Accepts: "Monday 08:30-10:00 Développement Web GI-3A Labo 1"
 */
export function parseTimetableText(text) {
  const lines = String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const rows = []
  const pattern =
    /^(?<day>[A-Za-zéûîôà]+)\.?\s+(?<start>\d{1,2}[:h]\d{2})\s*(?:-|–|—|to|à)\s*(?<end>\d{1,2}[:h]\d{2})\s+(?<rest>.+)$/i

  lines.forEach((line) => {
    const match = line.match(pattern)
    if (!match?.groups) return
    const day = DAY_NAMES[normalize(match.groups.day)]
    if (!day) return
    const normalizeTime = (value) => value.replace('h', ':').padStart(5, '0')
    const rest = match.groups.rest.split(/\s{2,}|\t|\s\|\s/).map((part) => part.trim()).filter(Boolean)
    const tail = rest.length >= 2 ? rest : match.groups.rest.split(/\s+-\s+/).map((part) => part.trim())
    const [module = '', className = '', room = ''] = tail
    rows.push({
      day,
      start: normalizeTime(match.groups.start),
      end: normalizeTime(match.groups.end),
      module,
      class: className,
      room,
    })
  })

  if (!rows.length) {
    throw new Error('No slots were detected. Use one line per slot: “Monday 08:30-10:00 Module — CLASS — Room”.')
  }
  return rows
}

export function resolveTimetableRows(rows, { classes = [], modules = [] } = {}) {
  return rows.map((row, index) => {
    const day = DAY_NAMES[normalize(row.day)] ?? DAYS.find((item) => normalize(item.label) === normalize(row.day))?.label ?? ''
    const start = String(row.start ?? '').replace('h', ':').trim()
    const end = String(row.end ?? '').replace('h', ':').trim()
    const moduleText = String(row.module ?? '').trim()
    const classText = String(row.class ?? '').trim()

    const module = modules.find(
      (item) =>
        normalize(item.code) === normalize(moduleText) ||
        normalize(item.name) === normalize(moduleText) ||
        (moduleText && normalize(item.name).includes(normalize(moduleText))) ||
        (moduleText && normalize(moduleText).includes(normalize(item.name))),
    )
    const klass = classes.find(
      (item) =>
        normalize(item.code) === normalize(classText) ||
        normalize(item.name) === normalize(classText) ||
        (classText && normalize(item.name).includes(normalize(classText))),
    )

    const issues = []
    if (!day || day === 'Sunday') issues.push('Day must be Monday–Saturday.')
    if (!/^\d{2}:\d{2}$/.test(start)) issues.push('Start time must be HH:MM.')
    if (!/^\d{2}:\d{2}$/.test(end)) issues.push('End time must be HH:MM.')
    if (start && end && /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && end <= start) {
      issues.push('End time must be after the start time.')
    }
    if (!module) issues.push(`Module “${moduleText || '—'}” was not found in this class.`)
    if (!klass) issues.push(`Class “${classText || '—'}” was not found.`)

    return {
      ...row,
      _key: `slot-${index}-${Date.now()}`,
      day,
      start,
      end,
      module: module?.name ?? moduleText,
      class: klass?.code ?? classText,
      room: String(row.room ?? '').trim(),
      module_id: module?.id ?? null,
      class_id: klass?.id ?? null,
      _issues: issues,
    }
  })
}

const AI_ENDPOINT = import.meta.env.VITE_AI_ENDPOINT ?? ''
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY ?? ''
const GEMINI_BASE_URL = import.meta.env.VITE_GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent'

export const aiConfigured = Boolean(AI_ENDPOINT || GEMINI_API_KEY)

/**
 * Send an image to a configured extraction endpoint.
 * Expected response: { sessions: [{ day, start, end, module, class, room }] }
 * Without an endpoint this throws a typed error so the UI can offer the prompt/paste fallback.
 */
export async function extractTimetableFromImage(file, context = {}) {
  const prompt = buildTimetablePrompt(context)

  if (AI_ENDPOINT) {
    const dataUrl = await readFileAsDataURL(file)
    const response = await fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: dataUrl,
        mimeType: file.type,
        fileName: file.name,
        prompt,
      }),
    })
    if (!response.ok) {
      throw new Error(`The extraction service returned ${response.status}. Try again or paste the timetable manually.`)
    }
    const payload = await response.json()
    const rows = payload.sessions ?? payload.rows ?? payload
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error('The extraction service did not return any sessions.')
    }
    return rows
  }

  if (GEMINI_API_KEY) {
    const dataUrl = await readFileAsDataURL(file)
    const base64 = dataUrl.split(',')[1]
    const mimeType = file.type || 'image/png'
    const url = `${GEMINI_BASE_URL}${GEMINI_BASE_URL.includes('?') ? '&' : '?'}key=${encodeURIComponent(GEMINI_API_KEY)}`
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: `${prompt}

Return ONLY valid JSON with a "sessions" array. Each session: day, start, end, module, class, room.` },
              { inline_data: { mime_type: mimeType, data: base64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    })
    if (!response.ok) {
      const detail = await response.text()
      throw new Error(`Gemini returned ${response.status}: ${detail.slice(0, 200)}`)
    }
    const payload = await response.json()
    const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text).join('') ?? ''
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      const start = text.indexOf('{')
      const end = text.lastIndexOf('}')
      if (start >= 0 && end > start) parsed = JSON.parse(text.slice(start, end + 1))
      else throw new Error('Gemini did not return valid JSON.')
    }
    const rows = Array.isArray(parsed) ? parsed : parsed.sessions ?? parsed.timetable ?? parsed.rows ?? []
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error('Gemini did not return any sessions.')
    }
    return rows
  }

  const error = new Error('AI image extraction is not connected in this deployment.')
  error.code = 'ai_not_configured'
  throw error
}

export function sampleExtraction() {
  return SAMPLE_TIMETABLE_ROWS.map((row) => ({ ...row }))
}
