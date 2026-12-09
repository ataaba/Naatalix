import { useState, useRef, useEffect } from 'react'
import { CaretDown } from '@phosphor-icons/react'

export interface Country {
  code: string
  dial: string
  flag: string
  name: string
}

export const CEDEAO_COUNTRIES: Country[] = [
  { code: 'SN', dial: '+221', flag: '🇸🇳', name: 'Sénégal' },
  { code: 'ML', dial: '+223', flag: '🇲🇱', name: 'Mali' },
  { code: 'CI', dial: '+225', flag: '🇨🇮', name: "Côte d'Ivoire" },
  { code: 'GN', dial: '+224', flag: '🇬🇳', name: 'Guinée' },
  { code: 'BF', dial: '+226', flag: '🇧🇫', name: 'Burkina Faso' },
  { code: 'NE', dial: '+227', flag: '🇳🇪', name: 'Niger' },
  { code: 'MR', dial: '+222', flag: '🇲🇷', name: 'Mauritanie' },
  { code: 'GM', dial: '+220', flag: '🇬🇲', name: 'Gambie' },
  { code: 'GW', dial: '+245', flag: '🇬🇼', name: 'Guinée-Bissau' },
  { code: 'SL', dial: '+232', flag: '🇸🇱', name: 'Sierra Leone' },
  { code: 'LR', dial: '+231', flag: '🇱🇷', name: 'Liberia' },
  { code: 'CV', dial: '+238', flag: '🇨🇻', name: 'Cap-Vert' },
  { code: 'GH', dial: '+233', flag: '🇬🇭', name: 'Ghana' },
  { code: 'TG', dial: '+228', flag: '🇹🇬', name: 'Togo' },
  { code: 'BJ', dial: '+229', flag: '🇧🇯', name: 'Bénin' },
  { code: 'NG', dial: '+234', flag: '🇳🇬', name: 'Nigeria' },
]

interface Props {
  value: string
  onChange: (fullNumber: string) => void
  inputStyle?: React.CSSProperties
  placeholder?: string
  disabled?: boolean
  autoFocus?: boolean
}

export default function PhoneInput({ value, onChange, inputStyle, placeholder = '77 123 45 67', disabled, autoFocus }: Props) {
  const [country, setCountry] = useState<Country>(CEDEAO_COUNTRIES[0])
  const [local, setLocal] = useState('')
  const [open, setOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Sync local ↔ value prop (strip dial code if already prefixed)
  useEffect(() => {
    if (!value) { setLocal(''); return }
    for (const c of CEDEAO_COUNTRIES) {
      if (value.startsWith(c.dial)) {
        setCountry(c)
        setLocal(value.slice(c.dial.length))
        return
      }
    }
    setLocal(value)
  }, []) // only on mount

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function handleLocalChange(e: React.ChangeEvent<HTMLInputElement>) {
    const digits = e.target.value.replace(/[^\d\s]/g, '')
    setLocal(digits)
    onChange(country.dial + digits.replace(/\s/g, ''))
  }

  function selectCountry(c: Country) {
    setCountry(c)
    setOpen(false)
    onChange(c.dial + local.replace(/\s/g, ''))
  }

  const base: React.CSSProperties = {
    padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--color-border)',
    background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: '14px',
    outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
    ...(inputStyle ?? {}),
  }

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'flex', gap: '8px' }}>
      {/* Sélecteur pays */}
      <button type="button" onClick={() => setOpen(v => !v)} disabled={disabled}
        style={{ ...base, display: 'flex', alignItems: 'center', gap: '6px', padding: '11px 12px', flexShrink: 0, cursor: 'pointer', userSelect: 'none', width: 'auto', minWidth: '90px' }}>
        <span style={{ fontSize: '18px', lineHeight: 1 }}>{country.flag}</span>
        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>{country.dial}</span>
        <CaretDown size={12} weight="bold" color="#94a3b8" />
      </button>

      {/* Dropdown */}
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 100, background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', boxShadow: '0 8px 24px rgba(0,0,0,.12)', minWidth: '220px', maxHeight: '260px', overflowY: 'auto', padding: '4px 0' }}>
          {CEDEAO_COUNTRIES.map((c) => (
            <button key={c.code} type="button" onClick={() => selectCountry(c)}
              style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '9px 14px', border: 'none', background: c.code === country.code ? '#f0f9ff' : 'transparent', cursor: 'pointer', textAlign: 'left', transition: 'background 0.1s' }}
              onMouseEnter={(e) => { if (c.code !== country.code) (e.currentTarget as HTMLButtonElement).style.background = '#f8fafc' }}
              onMouseLeave={(e) => { if (c.code !== country.code) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}>
              <span style={{ fontSize: '18px', lineHeight: 1, flexShrink: 0 }}>{c.flag}</span>
              <span style={{ fontSize: '13px', color: '#334155', flex: 1 }}>{c.name}</span>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#94a3b8' }}>{c.dial}</span>
            </button>
          ))}
        </div>
      )}

      {/* Champ numéro */}
      <input type="tel" value={local} onChange={handleLocalChange} placeholder={placeholder}
        disabled={disabled} autoFocus={autoFocus}
        style={{ ...base, flex: 1, minWidth: 0 }} />
    </div>
  )
}
