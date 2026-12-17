'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Bell, CalendarDays, Clock3, MapPin, Moon, Sun } from 'lucide-react'
import { useSiteConfig } from '@/lib/use-site-config'
import type { PrayerConfig } from '@/lib/site-config'
import { DEVICE_KEY, DISPLAY_CLIENT_KEY, DISPLAY_TOKEN_KEY, tenantRequest, TenantApiError, type TenantSession } from '@/lib/tenant-api'

type LivePrayerResponse = {
  zone: string
  date: string
  prayers: Array<{ name: string; time: string }>
}

export default function Page() {
  const [session, setSession] = useState<TenantSession | null>(null)
  const [checking, setChecking] = useState(true)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function unpair() {
    localStorage.removeItem(DISPLAY_TOKEN_KEY)
    localStorage.removeItem(DISPLAY_CLIENT_KEY)
    setSession(null)
  }

  useEffect(() => {
    const token = localStorage.getItem(DISPLAY_TOKEN_KEY)
    const clientKey = localStorage.getItem(DISPLAY_CLIENT_KEY)
    if (!token || !clientKey) { setChecking(false); return }
    let active = true
    tenantRequest<Omit<TenantSession, 'token'>>('session', { token }).then((result) => {
      if (!active) return
      if (result.clientKey !== clientKey) {
        localStorage.removeItem(DISPLAY_TOKEN_KEY)
        localStorage.removeItem(DISPLAY_CLIENT_KEY)
        setError('Sesi paparan tidak sah. Sila sambung semula.')
      } else {
        setSession({ ...result, token })
      }
    }).catch((reason: unknown) => {
      if (!active) return
      if (reason instanceof TenantApiError && reason.status === 401) {
        localStorage.removeItem(DISPLAY_TOKEN_KEY)
        localStorage.removeItem(DISPLAY_CLIENT_KEY)
        setError('Sesi tamat. Masukkan kod akses semula.')
      } else {
        setError('Tidak dapat mengesahkan paparan. Periksa sambungan dan cuba lagi.')
      }
    }).finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [])

  async function connect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await tenantRequest<TenantSession>('auth-code', { method: 'POST', body: { code: code.trim() } })
      localStorage.setItem(DISPLAY_TOKEN_KEY, result.token)
      localStorage.setItem(DISPLAY_CLIENT_KEY, result.clientKey)
      setCode('')
      setSession(result)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Tidak dapat menyambung paparan.')
    } finally { setBusy(false) }
  }

  if (checking) return <main className="tenant-gateway"><p>Memeriksa sambungan paparan…</p></main>
  if (!session) return (
    <main className="tenant-gateway">
      <section className="tenant-gateway-card">
        <div className="section-label">MOZZABOT · PAPARAN MASJID</div>
        <h1>Sambungkan paparan</h1>
        <p>Masukkan kod akses yang diberikan untuk masjid anda.</p>
        <form onSubmit={connect}>
          <label htmlFor="display-code">Kod akses</label>
          <input id="display-code" type="password" autoComplete="off" maxLength={128} value={code} onChange={(event) => setCode(event.target.value)} required />
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="primary-button" disabled={busy}>{busy ? 'Menyambung…' : 'Sambung paparan'}</button>
        </form>
        <Link href="/admin">Panel pengurus</Link><span> · </span><Link href="/control">Konsol pemilik</Link>
      </section>
    </main>
  )
  return <Display session={session} onUnpair={unpair} />
}

function Display({ session, onUnpair }: { session: TenantSession; onUnpair: () => void }) {
  const [now, setNow] = useState(() => new Date(0))
  const [slideIndex, setSlideIndex] = useState(0)
  const [livePrayers, setLivePrayers] = useState<PrayerConfig[] | null>(null)
  const [prayerStatus, setPrayerStatus] = useState<'loading' | 'live' | 'offline'>('loading')
  const { config, ready, error } = useSiteConfig(session.token)

  useEffect(() => {
    let presses = 0
    let resetTimer = 0
    function onKey(event: KeyboardEvent) {
      if (event.key !== '0' || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      window.clearTimeout(resetTimer)
      if (++presses >= 5) { onUnpair(); return }
      resetTimer = window.setTimeout(() => { presses = 0 }, 3000)
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); window.clearTimeout(resetTimer) }
  }, [onUnpair])

  useEffect(() => {
    let deviceId = localStorage.getItem(DEVICE_KEY)
    if (!deviceId) {
      deviceId = crypto.randomUUID()
      localStorage.setItem(DEVICE_KEY, deviceId)
    }
    const heartbeat = () => {
      void tenantRequest('heartbeat', { method: 'POST', token: session.token, body: { deviceId } })
        .catch((reason) => console.error('Display heartbeat failed:', reason))
    }
    heartbeat()
    const timer = window.setInterval(heartbeat, 60000)
    return () => window.clearInterval(timer)
  }, [session.token])

  useEffect(() => {
    setNow(new Date())
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (slideIndex >= config.slides.length) setSlideIndex(0)
  }, [config.slides.length, slideIndex])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIndex((current) => (current + 1) % config.slides.length)
    }, 9000)
    return () => window.clearInterval(timer)
  }, [config.slides.length])

  useEffect(() => {
    if (!config.useOfficialPrayerTimes) {
      setLivePrayers(null)
      setPrayerStatus('offline')
      return
    }

    setLivePrayers(null)
    setPrayerStatus('loading')
    let active = true
    async function refreshPrayerTimes() {
      try {
        const response = await fetch(`/api/prayer-times?zone=${encodeURIComponent(config.prayerZone)}`, { cache: 'no-store' })
        if (!response.ok) throw new Error('Prayer times are unavailable')
        const result: LivePrayerResponse = await response.json()
        if (!active || result.zone !== config.prayerZone || !Array.isArray(result.prayers)) return
        setLivePrayers((current) => {
          const iqamahByName = new Map((current ?? config.prayers).map((prayer) => [prayer.name, prayer.iqamah]))
          return result.prayers.map((prayer) => ({
            ...prayer,
            iqamah: iqamahByName.get(prayer.name) ?? config.prayers.find((item) => item.name === prayer.name)?.iqamah ?? '—',
          }))
        })
        setPrayerStatus('live')
      } catch {
        if (active) setPrayerStatus('offline')
      }
    }

    void refreshPrayerTimes()
    const timer = window.setInterval(() => void refreshPrayerTimes(), 30 * 60 * 1000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [config.prayerZone, config.prayers, config.useOfficialPrayerTimes])

  const dateLabel = new Intl.DateTimeFormat(config.locale, {
    timeZone: config.timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(now)
  const hijriParts = new Intl.DateTimeFormat(config.hijriLocale, {
    timeZone: config.timeZone, day: 'numeric', month: 'long', year: 'numeric',
  }).formatToParts(now)
  const hijriDay = hijriParts.find((part) => part.type === 'day')?.value
  const hijriMonth = hijriParts.find((part) => part.type === 'month')?.value
  const hijriYear = hijriParts.find((part) => part.type === 'year')?.value
  const timeLabel = new Intl.DateTimeFormat(config.locale, {
    timeZone: config.timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(now)
  const clockParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: config.timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now)
  const currentSeconds = Number(clockParts.find((part) => part.type === 'hour')?.value ?? 0) * 3600
    + Number(clockParts.find((part) => part.type === 'minute')?.value ?? 0) * 60
    + Number(clockParts.find((part) => part.type === 'second')?.value ?? 0)
  const prayers = config.useOfficialPrayerTimes && livePrayers ? livePrayers : config.prayers
  const nextPrayerIndex = prayers.findIndex((prayer) => {
    const [hour, minute] = prayer.time.split(':').map(Number)
    return hour * 3600 + minute * 60 > currentSeconds
  })
  const nextPrayer = prayers[nextPrayerIndex < 0 ? 0 : nextPrayerIndex]
  let secondsUntilPrayer = nextPrayer.time.split(':').map(Number)
    .reduce((seconds, value, index) => seconds + value * (index === 0 ? 3600 : 60), 0) - currentSeconds
  if (secondsUntilPrayer <= 0) secondsUntilPrayer += 86400
  const countdown = `${String(Math.floor(secondsUntilPrayer / 3600)).padStart(2, '0')}:${String(Math.floor(secondsUntilPrayer % 3600 / 60)).padStart(2, '0')}:${String(secondsUntilPrayer % 60).padStart(2, '0')}`
  const currentPrayerIndex = nextPrayerIndex < 0 ? prayers.length - 1 : (nextPrayerIndex + prayers.length - 1) % prayers.length
  const timezoneLabel = new Intl.DateTimeFormat(config.locale, {
    timeZone: config.timeZone, timeZoneName: 'short',
  }).formatToParts(now).find((part) => part.type === 'timeZoneName')?.value
  const slide = config.slides[slideIndex] ?? config.slides[0]

  if (error || !ready) return (
    <main className="tenant-gateway"><section className="tenant-gateway-card">
      <h1>{error ? 'Paparan tidak tersedia' : 'Memuatkan paparan…'}</h1>
      {error && <><p role="alert">{error}</p><button className="primary-button" onClick={() => window.location.reload()}>Cuba lagi</button><button className="lock-button" onClick={onUnpair}>Putuskan sambungan</button></>}
    </section></main>
  )

  return (
    <main className="signage-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Moon size={21} strokeWidth={1.5} /></div>
          <div><div className="brand-name">{config.mosqueName}</div><div className="brand-sub">{config.mosqueSubtitle}</div></div>
        </div>
        <div className="top-right">
          <div className="location"><MapPin size={14} />{config.location}</div>
          <Link className="admin-trigger" href="/admin">Admin panel <span aria-hidden="true">↗</span></Link>
        </div>
      </header>

      <section className="main-grid">
        <aside className="announcement-rail">
          <div className="rail-heading"><span className="live-dot" />HARI INI <Bell size={15} /></div>
          <div className="rail-date">{dateLabel}</div>
          <div className="hijri-card">
            <div className="hijri-label">KALENDAR HIJRAH</div>
            <div className="hijri-date">{hijriDay} <span>{hijriMonth}</span></div>
            <div className="hijri-year">{hijriYear} H</div>
            <div className="hijri-divider" />
            <div className="gregorian-small"><CalendarDays size={14} />{new Intl.DateTimeFormat(config.locale, {
              timeZone: config.timeZone, day: 'numeric', month: 'short', year: 'numeric',
            }).format(now)}</div>
          </div>
          <div className="announcements">
            <div className="section-label">PENGUMUMAN <span className="label-line" /></div>
            {config.announcements.map((item, index) => (
              <article className="announcement" key={`${item}-${index}`}>
                <div className="announcement-index">{String(index + 1).padStart(2, '0')}</div>
                <p>{item}</p>
              </article>
            ))}
            {config.announcements.length === 0 && <p className="empty-note">Tiada pengumuman terkini.</p>}
          </div>
          <div className="rail-footer"><span className="footer-rule" />SILA SENYAPKAN TELEFON BIMBIT</div>
        </aside>

        <div className="content-column">
          <section className="hero" style={{ backgroundImage: `linear-gradient(90deg, rgba(6,15,14,.91), rgba(6,15,14,.62) 52%, rgba(6,15,14,.15)), url('${slide.image}')` }}>
            <div className="hero-content">
              <div className="hero-eyebrow"><span className="eyebrow-mark" />{slide.eyebrow}</div>
              <h1>{slide.title.split('\n').map((line, index) => <span key={`${line}-${index}`}>{line}<br /></span>)}</h1>
              <p>{slide.text}</p>
            </div>
            <div className="hero-caption">{String(slideIndex + 1).padStart(2, '0')} / {String(config.slides.length).padStart(2, '0')}<span />{config.mosqueName}</div>
          </section>
          <section className="imam-panel">
            <div className="imam-heading">
              <div><div className="section-label">JADUAL IMAM</div><h2>Imam bertugas hari ini</h2></div>
              <div className="imam-date"><CalendarDays size={14} />{new Intl.DateTimeFormat(config.locale, {
                timeZone: config.timeZone, day: 'numeric', month: 'long',
              }).format(now)}</div>
            </div>
            <div className="imam-list">{config.imams.map((item, index) => (
              <div className="imam-row" key={`${item.prayer}-${index}`}>
                <span className="imam-prayer">{item.prayer}</span><span className="imam-dash" />
                <span className="imam-name">{item.imam}</span>
              </div>
            ))}</div>
          </section>
        </div>
      </section>

      <footer className="prayer-bar">
        <div className="next-prayer">
          <div className="next-icon"><Clock3 size={20} /></div>
          <div><div className="next-label">SOLAT SETERUSNYA</div><div className="next-name">{nextPrayer.name}<span> · {countdown}</span></div></div>
        </div>
        <div className="prayer-times">{prayers.map((prayer, index) => (
          <div className={`prayer-item ${index === currentPrayerIndex ? 'current' : ''}`} key={prayer.name}>
            <span className="prayer-name">{prayer.name}</span><span className="prayer-time">{prayer.time}</span>
            <span className="iqamah">Iqamah {prayer.iqamah}</span>
          </div>
        ))}</div>
        <div className="digital-clock">
          <Sun size={16} /><span>{timeLabel}</span><small>{timezoneLabel}</small>
          <small className="source-label">{prayerStatus === 'live' ? 'JAKIM' : config.useOfficialPrayerTimes ? 'SIMPAAN' : 'MANUAL'}</small>
          <span className={`source-indicator ${prayerStatus}`} title={prayerStatus === 'live' ? 'Data rasmi JAKIM' : 'Menggunakan jadual simpanan'} />
        </div>
      </footer>
      <div className="display-credit">Powered by <strong>MozzaBot</strong></div>
    </main>
  )
}
