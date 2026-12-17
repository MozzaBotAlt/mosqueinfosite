'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, Bell, CalendarDays, Clock3, Image, LockKeyhole, MapPin, Moon, ShieldCheck, Users, X } from 'lucide-react'
import { useSiteConfig } from '@/lib/use-site-config'
import type { SiteConfig } from '@/lib/site-config'
import { MANAGER_TOKEN_KEY, tenantRequest, type TenantSession } from '@/lib/tenant-api'

type AdminTab = 'mosque' | 'prayers' | 'imams' | 'announcements' | 'slides'

const TABS: Array<{ id: AdminTab; label: string; icon: typeof MapPin }> = [
  { id: 'mosque', label: 'Paparan', icon: MapPin },
  { id: 'prayers', label: 'Waktu solat', icon: Clock3 },
  { id: 'imams', label: 'Jadual imam', icon: Users },
  { id: 'announcements', label: 'Pengumuman', icon: Bell },
  { id: 'slides', label: 'Paparan utama', icon: Image },
]

export default function AdminPage() {
  const [adminToken, setAdminToken] = useState('')
  const [keyDraft, setKeyDraft] = useState('')
  const [adminError, setAdminError] = useState('')
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const token = sessionStorage.getItem(MANAGER_TOKEN_KEY)
    if (token) setAdminToken(token)
    setChecking(false)
  }, [])

  async function unlockAdmin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAdminError('')
    setBusy(true)
    try {
      const result = await tenantRequest<TenantSession>('manager/auth-code', { method: 'POST', body: { code: keyDraft.trim() } })
      sessionStorage.setItem(MANAGER_TOKEN_KEY, result.token)
      setAdminToken(result.token)
      setKeyDraft('')
    } catch (reason) {
      setAdminError(reason instanceof Error ? reason.message : 'Tidak dapat menyambung.')
    } finally { setBusy(false) }
  }

  if (checking) return <main className="tenant-gateway">Memuatkan…</main>
  if (adminToken) return <AdminEditor key={adminToken} adminToken={adminToken} onLock={() => {
    sessionStorage.removeItem(MANAGER_TOKEN_KEY)
    setAdminToken('')
  }} />

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <Link className="admin-back" href="/"><ArrowLeft size={16} />Kembali ke paparan</Link>
        <div className="admin-brand"><div className="brand-mark"><Moon size={18} /></div><span>PENGURUSAN PAPARAN</span></div>
      </header>
        <section className="admin-login">
          <div className="login-icon"><LockKeyhole size={22} /></div>
          <div className="section-label">AKSES PENTADBIR</div>
          <h1>Urus paparan masjid</h1>
          <p>Masukkan kod akses masjid untuk mengubah waktu solat, jadual imam dan makluman.</p>
          <form onSubmit={unlockAdmin}>
            <label htmlFor="admin-key">Kod akses masjid</label>
            <input id="admin-key" type="password" autoComplete="current-password" maxLength={128} value={keyDraft} onChange={(event) => setKeyDraft(event.target.value)} required />
            {adminError && <div className="login-error" role="alert">{adminError}</div>}
            <button className="primary-button" type="submit" disabled={busy}>Buka panel <span aria-hidden="true">→</span></button>
          </form>
          <div className="login-foot"><ShieldCheck size={14} /> Akses terhad kepada pentadbir</div>
        </section>
    </main>
  )
}

function AdminEditor({ adminToken, onLock }: { adminToken: string; onLock: () => void }) {
  const [tab, setTab] = useState<AdminTab>('mosque')
  const [announcementDraft, setAnnouncementDraft] = useState('')
  const { config, setConfig, ready, saveStatus, error, retrySave } = useSiteConfig(adminToken, true)
  const updateConfig = <K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) => {
    setConfig((current) => ({ ...current, [key]: value }))
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <Link className="admin-back" href="/"><ArrowLeft size={16} />Kembali ke paparan</Link>
        <div className="admin-brand"><div className="brand-mark"><Moon size={18} /></div><span>PENGURUSAN PAPARAN</span></div>
        <div className={`save-status ${ready ? 'ready' : ''}`}><span />{ready ? saveStatus : 'Memuatkan tetapan…'}</div>
      </header>
      {!ready ? (
        <section className="admin-login">
          <p role="status">{error || 'Memuatkan tetapan…'}</p>
          <button className="lock-button" onClick={onLock}>Kembali ke log masuk</button>
        </section>
      ) : (
        <div className="admin-layout">
          <aside className="admin-sidebar">
            <div className="sidebar-heading">KANDUNGAN</div>
            {TABS.map(({ id, label, icon: Icon }) => (
              <button className={`admin-tab ${tab === id ? 'selected' : ''}`} key={id} onClick={() => setTab(id)}>
                <Icon size={16} /><span>{label}</span>{tab === id && <span className="tab-marker" />}
              </button>
            ))}
            <div className="sidebar-bottom">
              <div className="save-badge" role="status"><span />{saveStatus}</div>
              {saveStatus.startsWith('Save failed') && <button className="lock-button" onClick={retrySave}>Cuba simpan semula</button>}
              <button className="lock-button" onClick={() => {
                if (['Settings loaded', 'Saved to backend'].includes(saveStatus) || window.confirm('Perubahan mungkin belum disimpan. Keluar juga?')) onLock()
              }}><LockKeyhole size={14} /> Kunci panel</button>
            </div>
          </aside>

          <section className="admin-workspace">
            <div className="workspace-heading">
              <div>
                <div className="section-label">TETAPAN PAPARAN</div>
                <h1>{TABS.find((item) => item.id === tab)?.label}</h1>
              </div>
              <div className="autosave-label"><span /> Simpanan automatik</div>
            </div>

            {tab === 'mosque' && (
              <div className="settings-card">
                <div className="card-intro"><h2>Maklumat masjid</h2><p>Butiran ini dipaparkan di skrin utama.</p></div>
                <div className="form-grid">
                  <label className="form-field"><span>Nama masjid</span><input value={config.mosqueName} onChange={(event) => updateConfig('mosqueName', event.target.value)} /></label>
                  <label className="form-field"><span>Keterangan ringkas</span><input value={config.mosqueSubtitle} onChange={(event) => updateConfig('mosqueSubtitle', event.target.value)} /></label>
                  <label className="form-field"><span>Lokasi</span><input value={config.location} onChange={(event) => updateConfig('location', event.target.value)} /></label>
                  <label className="form-field"><span>Zon waktu</span><input value={config.timeZone} onChange={(event) => updateConfig('timeZone', event.target.value)} /></label>
                </div>
                <div className="card-footnote"><CalendarDays size={15} /> Tarikh dan jam menggunakan zon waktu yang ditetapkan.</div>
              </div>
            )}

            {tab === 'prayers' && (
              <div className="settings-card prayer-settings">
                <div className="card-intro"><h2>Sumber waktu solat</h2><p>Data rasmi diambil terus daripada portal e-Solat JAKIM.</p></div>
                <div className="source-settings">
                  <label className="form-field zone-field"><span>Kod zon JAKIM</span><input value={config.prayerZone} onChange={(event) => updateConfig('prayerZone', event.target.value.toUpperCase())} maxLength={5} /></label>
                  <label className="toggle-setting">
                    <input type="checkbox" checked={config.useOfficialPrayerTimes} onChange={(event) => updateConfig('useOfficialPrayerTimes', event.target.checked)} />
                    <span className="toggle-track" />
                    <span><strong>Gunakan waktu rasmi</strong><small>Segarkan data secara automatik setiap 30 minit</small></span>
                  </label>
                </div>
                <div className="zone-help">Contoh kod zon: <code>KDH06</code> (Kedah). Waktu Iqamah kekal mengikut tetapan masjid.</div>
                <div className="prayer-table">
                  <div className="prayer-table-head"><span>WAKTU</span><span>JADUAL SIMPANAN</span><span>IQAMAH</span></div>
                  {config.prayers.map((prayer, index) => (
                    <div className="prayer-table-row" key={`${prayer.name}-${index}`}>
                      <strong>{prayer.name}</strong>
                      <input type="time" aria-label={`${prayer.name} prayer time`} value={prayer.time} onChange={(event) => updateConfig('prayers', config.prayers.map((row, rowIndex) => rowIndex === index ? { ...row, time: event.target.value } : row))} />
                      <input type="time" aria-label={`${prayer.name} iqamah time`} value={prayer.iqamah === '—' ? '' : prayer.iqamah} onChange={(event) => updateConfig('prayers', config.prayers.map((row, rowIndex) => rowIndex === index ? { ...row, iqamah: event.target.value || '—' } : row))} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'imams' && (
              <div className="settings-card">
                <div className="card-intro"><h2>Imam bertugas</h2><p>Nama yang dipaparkan bagi setiap waktu solat.</p></div>
                <div className="form-grid imam-fields">
                  {config.imams.map((item, index) => (
                    <label className="form-field" key={`${item.prayer}-${index}`}><span>{item.prayer}</span><input value={item.imam} onChange={(event) => updateConfig('imams', config.imams.map((row, rowIndex) => rowIndex === index ? { ...row, imam: event.target.value } : row))} /></label>
                  ))}
                </div>
              </div>
            )}

            {tab === 'announcements' && (
              <div className="settings-card">
                <div className="card-intro"><h2>Makluman jemaah</h2><p>Pengumuman yang kelihatan pada skrin utama.</p></div>
                <div className="announcement-editor">
                  {config.announcements.map((item, index) => (
                    <div className="announcement-edit-row" key={`${item}-${index}`}>
                      <span className="announcement-number">{String(index + 1).padStart(2, '0')}</span><span className="announcement-copy">{item}</span>
                      <button aria-label={`Padam pengumuman ${index + 1}`} onClick={() => updateConfig('announcements', config.announcements.filter((_, rowIndex) => rowIndex !== index))}><X size={15} /></button>
                    </div>
                  ))}
                  {config.announcements.length === 0 && <p className="empty-note">Belum ada pengumuman.</p>}
                </div>
                <form className="add-announcement" onSubmit={(event) => {
                  event.preventDefault()
                  const announcement = announcementDraft.trim()
                  if (announcement) {
                    updateConfig('announcements', [...config.announcements, announcement])
                    setAnnouncementDraft('')
                  }
                }}>
                  <input value={announcementDraft} onChange={(event) => setAnnouncementDraft(event.target.value)} placeholder="Tulis pengumuman baharu…" aria-label="Pengumuman baharu" />
                  <button className="primary-button" type="submit">Tambah</button>
                </form>
              </div>
            )}

            {tab === 'slides' && (
              <div className="settings-card slide-settings">
                <div className="card-intro"><h2>Kandungan utama</h2><p>Teks dan imej utama pada skrin paparan.</p></div>
                {config.slides.map((slide, index) => (
                  <div className="slide-edit-card" key={`slide-${index}`}>
                    <div className="slide-edit-heading"><span>SLIDE {String(index + 1).padStart(2, '0')}</span><span className="slide-active">{index === 0 ? 'DIPAPARKAN' : 'SIMPANAN'}</span></div>
                    <label className="form-field"><span>Tajuk kecil</span><input value={slide.eyebrow} onChange={(event) => updateConfig('slides', config.slides.map((row, rowIndex) => rowIndex === index ? { ...row, eyebrow: event.target.value } : row))} /></label>
                    <label className="form-field"><span>Tajuk utama</span><input value={slide.title} onChange={(event) => updateConfig('slides', config.slides.map((row, rowIndex) => rowIndex === index ? { ...row, title: event.target.value } : row))} /></label>
                    <label className="form-field"><span>Penerangan</span><input value={slide.text} onChange={(event) => updateConfig('slides', config.slides.map((row, rowIndex) => rowIndex === index ? { ...row, text: event.target.value } : row))} /></label>
                    <label className="form-field"><span>URL imej</span><input value={slide.image} onChange={(event) => updateConfig('slides', config.slides.map((row, rowIndex) => rowIndex === index ? { ...row, image: event.target.value } : row))} /></label>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
