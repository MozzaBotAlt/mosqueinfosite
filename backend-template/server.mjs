import express from 'express'
import helmet from 'helmet'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const port = Number(process.env.PORT ?? 8787)
const token = process.env.MOSQUE_BACKEND_TOKEN
const templateDirectory = dirname(fileURLToPath(import.meta.url))
const configPath = process.env.MOSQUE_CONFIG_FILE
  ? resolve(process.env.MOSQUE_CONFIG_FILE)
  : resolve(templateDirectory, 'site-config.json')

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port')
}
if (!token) {
  throw new Error('MOSQUE_BACKEND_TOKEN is required; set it in the backend environment')
}

function isSiteConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const isString = (item) => typeof item === 'string'
  return isString(value.mosqueName)
    && isString(value.mosqueSubtitle)
    && isString(value.location)
    && isString(value.timeZone)
    && isString(value.prayerZone)
    && typeof value.useOfficialPrayerTimes === 'boolean'
    && isString(value.locale)
    && isString(value.hijriLocale)
    && Array.isArray(value.prayers)
    && value.prayers.length > 0
    && value.prayers.every((item) => item && isString(item.name) && isString(item.time) && isString(item.iqamah))
    && Array.isArray(value.imams)
    && value.imams.every((item) => item && isString(item.prayer) && isString(item.imam))
    && Array.isArray(value.announcements)
    && value.announcements.every(isString)
    && Array.isArray(value.slides)
    && value.slides.length > 0
    && value.slides.every((item) => item && isString(item.eyebrow) && isString(item.title) && isString(item.text) && isString(item.image))
}

async function saveConfig(config) {
  await mkdir(dirname(configPath), { recursive: true })
  const temporaryPath = `${configPath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporaryPath, `${JSON.stringify(config, null, 2)}\n`, { flag: 'wx' })
    await rename(temporaryPath, configPath)
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined)
    throw error
  }
}

const app = express()
app.use(helmet())
app.disable('x-powered-by')
app.use(express.json({ limit: '64kb', strict: true }))
app.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store')
  next()
})

function requireBackendToken(request, response, next) {
  if (request.get('authorization') !== `Bearer ${token}`) {
    response.status(401).json({ error: 'Backend authorization required' })
    return
  }
  next()
}

app.get('/health', (_request, response) => {
  response.json({ ok: true })
})

app.route('/api/site-config')
  .get(requireBackendToken, async (_request, response, next) => {
    try {
      const config = JSON.parse(await readFile(configPath, 'utf8'))
      if (!isSiteConfig(config)) {
        response.status(500).json({ error: 'Stored settings do not match the mosque site config' })
        return
      }
      response.json(config)
    } catch (error) {
      next(error)
    }
  })
  .put(requireBackendToken, async (request, response, next) => {
    if (!isSiteConfig(request.body)) {
      response.status(400).json({ error: 'Invalid site settings' })
      return
    }

    try {
      await saveConfig(request.body)
      response.json({ saved: true })
    } catch (error) {
      next(error)
    }
  })

app.use((request, response) => {
  response.status(404).json({ error: 'Not found' })
})

app.use((error, _request, response, _next) => {
  if (error?.type === 'entity.too.large') {
    response.status(413).json({ error: 'Request body is too large' })
    return
  }
  if (error instanceof SyntaxError && 'body' in error) {
    response.status(400).json({ error: 'Request body must be valid JSON' })
    return
  }

  console.error('Backend request failed:', error)
  if (!response.headersSent) response.status(500).json({ error: 'Unable to process backend request' })
})

app.listen(port, () => {
  console.log(`Mosque settings Express backend listening on port ${port}`)
})
