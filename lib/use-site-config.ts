'use client'

import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { DEFAULT_SITE_CONFIG, normalizeSiteConfig, type SiteConfig } from '@/lib/site-config'
import { tenantRequest } from '@/lib/tenant-api'

export function useSiteConfig(token: string, editable = false) {
  const [config, setConfigState] = useState<SiteConfig>(DEFAULT_SITE_CONFIG)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [saveStatus, setSaveStatus] = useState('Loading settings…')
  const [version, setVersion] = useState(0)
  const currentVersion = useRef(0)
  const saveQueue = useRef(Promise.resolve())

  const setConfig = useCallback((update: SetStateAction<SiteConfig>) => {
    setConfigState(update)
    setSaveStatus('Unsaved changes')
    setVersion(++currentVersion.current)
  }, [])
  const retrySave = useCallback(() => {
    setSaveStatus('Unsaved changes')
    setVersion(++currentVersion.current)
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await tenantRequest<unknown>('data', { token })
        const loaded = normalizeSiteConfig(result)
        if (!loaded) throw new Error('Backend returned invalid settings')
        if (active) {
          setConfigState((current) => {
            if (JSON.stringify(current) === JSON.stringify(loaded)) return current
            return JSON.stringify(current.prayers) === JSON.stringify(loaded.prayers)
              ? { ...loaded, prayers: current.prayers }
              : loaded
          })
          setReady(true)
          setError('')
          setSaveStatus('Settings loaded')
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load settings')
      }
    }
    void load()
    const timer = editable ? undefined : window.setInterval(() => void load(), 30000)
    return () => { active = false; if (timer !== undefined) window.clearInterval(timer) }
  }, [token, editable])

  useEffect(() => {
    if (!editable || !ready || !version) return
    const snapshot = config
    const timer = window.setTimeout(() => {
      setSaveStatus('Saving…')
      saveQueue.current = saveQueue.current.then(async () => {
        try {
          await tenantRequest('data', { method: 'PUT', token, body: snapshot })
          if (currentVersion.current === version) setSaveStatus('Saved to backend')
        } catch (reason) {
          if (currentVersion.current === version) {
            setSaveStatus(reason instanceof Error ? `Save failed: ${reason.message}` : 'Save failed')
          }
        }
      })
    }, 650)
    return () => window.clearTimeout(timer)
  }, [config, editable, ready, token, version])

  return { config, setConfig, ready, saveStatus, error, retrySave }
}
