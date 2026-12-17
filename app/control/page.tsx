'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { OWNER_TOKEN_KEY, tenantRequest, TenantApiError } from '@/lib/tenant-api'

type Client = { client_key: string; folder_path: string; status: string; live_devices: string | number }
type AuditEntry = { id: string | number; action: string; subject_client_key: string | null; created_at: string }

export default function ControlPage() {
  const [token, setToken] = useState('')
  const [checking, setChecking] = useState(true)
  const [code, setCode] = useState('')
  const [clientKey, setClientKey] = useState('')
  const [clients, setClients] = useState<Client[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [message, setMessage] = useState('')
  const [oneTimeCode, setOneTimeCode] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setToken(sessionStorage.getItem(OWNER_TOKEN_KEY) || '')
    setChecking(false)
  }, [])

  const signOut = useCallback(() => {
    sessionStorage.removeItem(OWNER_TOKEN_KEY)
    setToken('')
    setClients([])
    setAudit([])
  }, [])

  const refresh = useCallback(async () => {
    if (!token) return
    try {
      const [registry, history] = await Promise.all([
        tenantRequest<{ clients: Client[] }>('admin/clients', { token }),
        tenantRequest<{ entries: AuditEntry[] }>('admin/audit', { token }),
      ])
      setClients(registry.clients)
      setAudit(history.entries)
      setMessage('')
    } catch (reason) {
      if (reason instanceof TenantApiError && reason.status === 401) signOut()
      setMessage(reason instanceof Error ? reason.message : 'Unable to load the owner console.')
    }
  }, [token, signOut])

  useEffect(() => {
    if (!token) return
    void refresh()
    const timer = window.setInterval(() => void refresh(), 30000)
    return () => window.clearInterval(timer)
  }, [token, refresh])

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const result = await tenantRequest<{ token: string }>('admin/auth-code', { method: 'POST', body: { code: code.trim() } })
      sessionStorage.setItem(OWNER_TOKEN_KEY, result.token)
      setToken(result.token)
      setCode('')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Unable to sign in.')
    } finally { setBusy(false) }
  }

  async function action(path: string, method: string, body?: unknown, rotatesOwner = false) {
    setBusy(true)
    setMessage('')
    try {
      const result = await tenantRequest<{ accessCode?: string }>(path, { method, token, body })
      if (result.accessCode) setOneTimeCode(result.accessCode)
      if (rotatesOwner) signOut()
      else await refresh()
      return true
    } catch (reason) {
      if (reason instanceof TenantApiError && reason.status === 401) signOut()
      setMessage(reason instanceof Error ? reason.message : 'Operation failed.')
      return false
    } finally { setBusy(false) }
  }

  if (checking) return <main className="tenant-gateway">Loading…</main>
  return (
    <main className="control-shell">
      <header className="control-header">
        <div><div className="section-label">MOZZABOT / MOSQUE DISPLAY</div><h1>Owner console</h1></div>
        <div><Link href="/">Display</Link>{token && <button className="lock-button" onClick={signOut}>Sign out</button>}</div>
      </header>
      {oneTimeCode && <section className="control-card one-time-code" role="status">
        <h2>Save this one-time code</h2><p>It cannot be shown again. Share it securely.</p><code>{oneTimeCode}</code>
        <button className="primary-button" onClick={() => setOneTimeCode('')}>I have saved it</button>
      </section>}
      {message && <p className="login-error" role="alert">{message}</p>}
      {!oneTimeCode && (!token ? (
        <section className="control-card control-login">
          <h2>Owner sign in</h2><p>Use your separate owner master code.</p>
          <form onSubmit={login} className="control-form">
            <label htmlFor="owner-code">Owner code</label>
            <input id="owner-code" type="password" maxLength={128} value={code} onChange={(event) => setCode(event.target.value)} required />
            <button className="primary-button" disabled={busy}>Sign in</button>
          </form>
        </section>
      ) : (
        <>
          <section className="control-card">
            <h2>Clients</h2><p>Issue a unique code for each mosque. Counts show devices seen within five minutes.</p>
            <form className="control-form control-register" onSubmit={async (event) => {
              event.preventDefault()
              if (await action('admin/clients', 'POST', { clientKey })) setClientKey('')
            }}>
              <label htmlFor="client-key">Client key</label>
              <input id="client-key" pattern="[a-z0-9](?:[a-z0-9]|-){0,62}" maxLength={63} placeholder="masjid-example" value={clientKey} onChange={(event) => setClientKey(event.target.value)} required />
              <button className="primary-button" disabled={busy}>Create client</button>
            </form>
            <div className="control-table-wrap"><table className="control-table">
              <thead><tr><th>Client</th><th>Status</th><th>Devices</th><th>Actions</th></tr></thead>
              <tbody>{clients.map((client) => <tr key={client.client_key}>
                <td>{client.client_key}</td><td>{client.status}</td><td>{client.live_devices}</td>
                <td className="control-actions">
                  <button disabled={busy} onClick={() => { if (window.confirm(`Rotate the access code for ${client.client_key}? Existing sessions will end.`)) void action(`admin/clients/${client.client_key}/access-code`, 'PUT') }}>Rotate code</button>
                  <button disabled={busy} onClick={() => void action(`admin/clients/${client.client_key}/status`, 'PUT', { status: client.status === 'active' ? 'suspended' : 'active' })}>{client.status === 'active' ? 'Suspend' : 'Restore'}</button>
                  {client.status !== 'terminated' && <button disabled={busy} onClick={() => { if (window.confirm(`Terminate ${client.client_key}? Its data will be retained.`)) void action(`admin/clients/${client.client_key}/status`, 'PUT', { status: 'terminated' }) }}>Terminate</button>}
                  <button disabled={busy} onClick={() => { const confirmClientKey = window.prompt(`Permanently delete all data for ${client.client_key}. Type the client key to confirm.`); if (confirmClientKey === client.client_key) void action(`admin/clients/${client.client_key}`, 'DELETE', { confirmClientKey }) }}>Delete</button>
                </td>
              </tr>)}</tbody>
            </table></div>
            {!clients.length && <p>No clients registered.</p>}
          </section>
          <section className="control-card">
            <h2>Owner security</h2><p>Rotating the master code ends all owner sessions.</p>
            <button disabled={busy} onClick={() => { if (window.confirm('Rotate the owner master code?')) void action('admin/master-code', 'PUT', undefined, true) }}>Rotate master code</button>
          </section>
          <section className="control-card">
            <h2>Recent audit history</h2>
            <ul className="control-audit">{audit.map((entry) => <li key={entry.id}>{entry.action}{entry.subject_client_key ? ` · ${entry.subject_client_key}` : ''} <time>{new Date(entry.created_at).toLocaleString()}</time></li>)}</ul>
          </section>
        </>
      ))}
    </main>
  )
}
