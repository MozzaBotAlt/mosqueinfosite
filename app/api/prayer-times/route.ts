import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

const MALAY_MONTHS: Record<string, string> = {
  Jan: '01', Feb: '02', Mac: '03', Apr: '04', Mei: '05', Jun: '06',
  Jul: '07', Ogo: '08', Sep: '09', Okt: '10', Nov: '11', Dis: '12',
}

type OfficialPrayerDay = {
  date: string
  fajr: string
  syuruk: string
  dhuhr: string
  asr: string
  maghrib: string
  isha: string
}

function getMalaysiaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function parseOfficialDate(value: string) {
  const match = /^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(value)
  if (!match || !MALAY_MONTHS[match[2]]) return null
  return `${match[3]}-${MALAY_MONTHS[match[2]]}-${match[1]}`
}

function isPrayerDay(value: unknown): value is OfficialPrayerDay {
  if (!value || typeof value !== 'object') return false
  const day = value as Partial<OfficialPrayerDay>
  return ['date', 'fajr', 'syuruk', 'dhuhr', 'asr', 'maghrib', 'isha']
    .every((key) => typeof day[key as keyof OfficialPrayerDay] === 'string')
}

function formatTime(value: string) {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value)
  if (!match) throw new Error('Official prayer-time response contains an invalid time')
  return `${match[1]}:${match[2]}`
}

export async function GET(request: Request) {
  const zone = new URL(request.url).searchParams.get('zone') ?? ''
  if (!/^[A-Z]{3}\d{2}$/.test(zone)) {
    return NextResponse.json({ error: 'A valid Malaysian prayer zone is required' }, { status: 400 })
  }

  const officialUrl = new URL('https://www.e-solat.gov.my/index.php')
  officialUrl.searchParams.set('r', 'esolatApi/takwimsolat')
  officialUrl.searchParams.set('period', 'week')
  officialUrl.searchParams.set('zone', zone)

  try {
    const response = await fetch(officialUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Error(`JAKIM e-Solat returned ${response.status}`)

    const result: unknown = await response.json()
    if (!result || typeof result !== 'object' || !('prayerTime' in result) || !Array.isArray(result.prayerTime)) {
      throw new Error('JAKIM e-Solat returned an invalid response')
    }
    const days = result.prayerTime.filter(isPrayerDay)
    const today = days.find((day) => parseOfficialDate(day.date) === getMalaysiaDate())
    if (!today) throw new Error(`No official prayer times found for ${zone} today`)

    return NextResponse.json({
      zone,
      date: today.date,
      prayers: [
        { name: 'Subuh', time: formatTime(today.fajr) },
        { name: 'Syuruk', time: formatTime(today.syuruk) },
        { name: 'Zohor', time: formatTime(today.dhuhr) },
        { name: 'Asar', time: formatTime(today.asr) },
        { name: 'Maghrib', time: formatTime(today.maghrib) },
        { name: 'Isyak', time: formatTime(today.isha) },
      ],
      source: 'JAKIM e-Solat',
    })
  } catch {
    return NextResponse.json({ error: 'Unable to retrieve today’s official prayer times' }, { status: 502 })
  }
}
