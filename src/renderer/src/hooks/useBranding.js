import { useEffect, useState } from 'react'
import { defaultBranding } from '../utils/branding'

const getContrastText = (hexColor) => {
  const clean = String(hexColor || '').replace('#', '')
  if (!/^([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(clean)) return '#ffffff'

  const full = clean.length === 3
    ? clean
        .split('')
        .map((character) => character + character)
        .join('')
    : clean

  const red = parseInt(full.slice(0, 2), 16)
  const green = parseInt(full.slice(2, 4), 16)
  const blue = parseInt(full.slice(4, 6), 16)
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255

  return luminance > 0.68 ? '#0f172a' : '#ffffff'
}

export function useBranding() {
  const [branding, setBranding] = useState(() => {
    if (typeof window === 'undefined') return defaultBranding

    try {
      const stored = JSON.parse(window.localStorage.getItem('inventario-branding') || 'null')
      return stored ? { ...defaultBranding, ...stored } : defaultBranding
    } catch {
      return defaultBranding
    }
  })

  useEffect(() => {
    window.localStorage.setItem('inventario-branding', JSON.stringify(branding))
  }, [branding])

  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--primary', branding.primaryColor)
    root.setProperty('--primary-strong', branding.secondaryColor)
    root.setProperty('--on-primary', getContrastText(branding.primaryColor))
    root.setProperty('--on-primary-strong', getContrastText(branding.secondaryColor))
    root.setProperty('--bg-1', branding.backgroundColor)
    root.setProperty('--bg-2', branding.backgroundColor)
    root.setProperty('--text', branding.textColor)
  }, [branding])

  const handleLogoUpload = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      setBranding((current) => ({ ...current, logoDataUrl: String(reader.result || '') }))
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  const handleResetBranding = () => {
    setBranding(defaultBranding)
  }

  return {
    branding,
    setBranding,
    handleLogoUpload,
    handleResetBranding
  }
}
