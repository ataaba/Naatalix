import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeSlash, CheckCircle, Phone, EnvelopeSimple } from '@phosphor-icons/react'
import { authApi } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import PhoneInput from '@/components/PhoneInput'

type Step = 'credentials' | 'otp'
type IdentifierMode = 'phone' | 'email'

const BRAND_FEATURES = [
  'CRM & pipeline commercial',
  'Devis, commandes et factures en FCFA',
  'Suivi des stocks et alertes de rupture',
  'Analyse de santé financière',
  'Accès par rôle — Admin, Commercial, Finance, Stock',
]

export default function LoginPage() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const token = useAuthStore((s) => s.token)

  useEffect(() => { if (token) navigate('/dashboard', { replace: true }) }, [token, navigate])

  const [mode, setMode] = useState<IdentifierMode>('phone')
  const [step, setStep] = useState<Step>('credentials')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [pendingTempToken, setPendingTempToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const { data } = await authApi.login(identifier, password)
      if (data.requiresTwoFactor && data.tempToken) {
        setPendingTempToken(data.tempToken)
        setStep('otp')
      } else {
        setAuth(data.token, data.user, data.company)
        navigate('/dashboard')
      }
    } catch (err: any) {
      const status = err?.response?.status
      if (status === 403) {
        setError('Votre compte a été suspendu. Contactez votre administrateur ou le support ATAABA.')
      } else {
        setError('Identifiants incorrects. Vérifiez votre ' + (mode === 'phone' ? 'numéro de téléphone' : 'adresse email') + ' et votre mot de passe.')
      }
    } finally {
      setLoading(false)
    }
  }

  function handleOtpChange(index: number, value: string) {
    if (!/^\d?$/.test(value)) return
    const next = [...otp]
    next[index] = value
    setOtp(next)
    if (value && index < 5) otpRefs.current[index + 1]?.focus()
  }

  function handleOtpKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  async function handleOtpSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!pendingTempToken) return
    setError(null)
    setLoading(true)
    try {
      const { data } = await authApi.verifyOtp(pendingTempToken, otp.join(''))
      setAuth(data.token, data.user, data.company)
      navigate('/dashboard')
    } catch {
      setError('Code incorrect ou expiré. Vérifiez et réessayez.')
    } finally {
      setLoading(false)
    }
  }

  function switchMode(m: IdentifierMode) {
    setMode(m)
    setIdentifier('')
    setError(null)
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '11px 14px', borderRadius: '10px',
    border: '1px solid var(--color-border)', background: 'var(--color-surface)',
    color: 'var(--color-text)', fontSize: '14px', outline: 'none',
    transition: 'border-color 0.15s', boxSizing: 'border-box',
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', fontFamily: 'var(--font-sans)' }}>
      <style>{`
        .login-brand-panel { display: none; }
        .login-mobile-logo { display: flex; }
        @media(min-width: 1024px) {
          .login-brand-panel { display: flex !important; }
          .login-mobile-logo { display: none !important; }
        }
        @media(max-width: 400px) {
          .login-otp-input { width: 38px !important; height: 46px !important; font-size: 18px !important; }
        }
      `}</style>

      {/* Left brand panel */}
      <div className="login-brand-panel" style={{
        width: '420px', flexShrink: 0, background: 'var(--color-sidebar-bg)',
        flexDirection: 'column', justifyContent: 'space-between',
        padding: '40px 40px 32px',
      }}>
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '12px', textDecoration: 'none' }}>
          <img src="/logo.png" alt="Naatalix" style={{ height: '44px', width: 'auto' }} />
          <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', marginTop: '2px' }}>par ATAABA</div>
        </Link>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ color: '#fff', fontSize: '28px', fontWeight: 800, lineHeight: 1.2, marginBottom: '12px', letterSpacing: '-0.4px' }}>
              Pilotez votre PME<br />en toute sérénité.
            </h2>
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '14px', lineHeight: 1.65 }}>
              La plateforme de gestion pensée pour les entreprises d'Afrique de l'Ouest.
            </p>
          </div>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: 0, listStyle: 'none' }}>
            {BRAND_FEATURES.map((f, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: 'rgba(255,255,255,0.65)' }}>
                <CheckCircle size={14} weight="fill" color="var(--color-primary)" style={{ flexShrink: 0 }} />
                {f}
              </li>
            ))}
          </ul>
        </div>

        <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: '12px' }}>
          © {new Date().getFullYear()} ATAABA · Dakar, Sénégal
        </div>
      </div>

      {/* Right form panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 'clamp(24px, 5vw, 48px)', background: 'var(--color-background)', overflowY: 'auto', minHeight: '100vh' }}>

        <Link to="/" className="login-mobile-logo" style={{ alignItems: 'center', gap: '10px', marginBottom: '32px', textDecoration: 'none' }}>
          <img src="/logo.png" alt="Naatalix" style={{ height: '36px', width: 'auto' }} />
        </Link>

        <div style={{ width: '100%', maxWidth: '400px' }}>

          {step === 'credentials' ? (
            <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-text)', marginBottom: '6px', letterSpacing: '-0.3px' }}>
                  Connexion
                </h1>
                <p style={{ fontSize: '14px', color: 'var(--color-text-secondary)' }}>
                  Accédez à votre espace professionnel
                </p>
              </div>

              {/* Toggle phone / email */}
              <div style={{ display: 'flex', gap: '8px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '10px', padding: '4px' }}>
                {(['phone', 'email'] as IdentifierMode[]).map((m) => (
                  <button key={m} type="button" onClick={() => switchMode(m)}
                    style={{ flex: 1, padding: '7px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', transition: 'background 0.15s, color 0.15s',
                      background: mode === m ? 'var(--color-primary)' : 'transparent',
                      color: mode === m ? '#fff' : 'var(--color-text-muted)',
                    }}>
                    {m === 'phone' ? <Phone size={14} weight="bold" /> : <EnvelopeSimple size={14} weight="bold" />}
                    {m === 'phone' ? 'Téléphone' : 'Email'}
                  </button>
                ))}
              </div>

              {error && (
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--color-danger-bg)', border: '1px solid var(--color-danger)', color: 'var(--color-danger-text)', fontSize: '13px', lineHeight: 1.5 }}>
                  {error}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>
                    {mode === 'phone' ? 'Numéro de téléphone' : 'Adresse email'}
                  </span>
                  {mode === 'phone' ? (
                    <PhoneInput
                      key="phone"
                      value={identifier}
                      onChange={setIdentifier}
                      inputStyle={inputStyle}
                      autoFocus
                    />
                  ) : (
                    <input
                      key="email"
                      type="email"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="contact@monentreprise.sn"
                      style={inputStyle}
                      onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                      onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')}
                      autoFocus
                    />
                  )}
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>Mot de passe</span>
                    <Link to="/forgot-password" style={{ fontSize: '12px', color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 500 }}>
                      Mot de passe oublié ?
                    </Link>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      style={{ ...inputStyle, paddingRight: '44px' }}
                      onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                      onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')}
                    />
                    <button type="button" onClick={() => setShowPassword((v) => !v)}
                      style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex', padding: '2px' }}>
                      {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>
              </div>

              <button type="submit" disabled={loading}
                style={{ width: '100%', padding: '13px', borderRadius: '11px', border: 'none', background: 'var(--color-primary)', color: '#fff', fontSize: '15px', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.75 : 1, transition: 'opacity 0.2s' }}>
                {loading ? 'Connexion...' : 'Se connecter'}
              </button>

              <p style={{ textAlign: 'center', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                Pas encore de compte ?{' '}
                <Link to="/register" style={{ color: 'var(--color-primary)', fontWeight: 600, textDecoration: 'none' }}>
                  Créer un espace entreprise
                </Link>
              </p>
            </form>

          ) : (
            <form onSubmit={handleOtpSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div>
                <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--color-text)', marginBottom: '6px' }}>
                  Vérification en deux étapes
                </h1>
                <p style={{ fontSize: '14px', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                  Un code à 6 chiffres a été envoyé à votre adresse email.
                </p>
              </div>

              {error && (
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--color-danger-bg)', border: '1px solid var(--color-danger)', color: 'var(--color-danger-text)', fontSize: '13px' }}>
                  {error}
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'nowrap' }}>
                {otp.map((digit, i) => (
                  <input key={i} className="login-otp-input"
                    ref={(el) => { otpRefs.current[i] = el }}
                    type="text" inputMode="numeric" maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    style={{
                      width: '46px', height: '54px',
                      textAlign: 'center', fontSize: '20px', fontWeight: 700,
                      borderRadius: '12px', border: '1.5px solid var(--color-border)',
                      background: 'var(--color-surface)', color: 'var(--color-text)',
                      outline: 'none', transition: 'border-color 0.15s',
                      caretColor: 'var(--color-primary)', flexShrink: 0,
                    }}
                    onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                    onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')}
                  />
                ))}
              </div>

              <button type="submit" disabled={loading || otp.some((d) => !d)}
                style={{ width: '100%', padding: '13px', borderRadius: '11px', border: 'none', background: 'var(--color-primary)', color: '#fff', fontSize: '15px', fontWeight: 600, cursor: (loading || otp.some((d) => !d)) ? 'not-allowed' : 'pointer', opacity: (loading || otp.some((d) => !d)) ? 0.65 : 1, transition: 'opacity 0.2s' }}>
                {loading ? 'Vérification...' : 'Confirmer'}
              </button>

              <button type="button" onClick={() => { setStep('credentials'); setOtp(['', '', '', '', '', '']); setError(null) }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', fontSize: '13px', textDecoration: 'underline' }}>
                Retour à la connexion
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
