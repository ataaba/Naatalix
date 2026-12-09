import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeSlash, CheckCircle } from '@phosphor-icons/react'
import { companyApi } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import PhoneInput from '@/components/PhoneInput'

const PLANS = [
  { id: 'essentiel', name: 'Essentiel', prixMensuel: 5_000, prixAnnuel: 50_000, limits: '3 utilisateurs · 1 site', popular: false,
    features: ['CRM & Devis/Factures', 'Stock & catalogue', 'PDF professionnels'] },
  { id: 'pro', name: 'Pro', prixMensuel: 10_000, prixAnnuel: 100_000, limits: '10 utilisateurs · 3 sites', popular: true,
    features: ['Pipeline & Avoirs', 'Alertes de stock', 'Score Santé Financière', 'Simulations de rentabilité'] },
  { id: 'business', name: 'Business', prixMensuel: 20_000, prixAnnuel: 200_000, limits: 'Illimité · Multi-sites', popular: false,
    features: ['Toutes fonctionnalités Pro', 'API access', 'Support prioritaire'] },
] as const

type PlanId = typeof PLANS[number]['id']
type Cycle = 'mensuel' | 'annuel'

const fmtPrice = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

interface FormState {
  companyName: string
  firstName: string
  lastName: string
  phone: string
  email: string
  password: string
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const token = useAuthStore((s) => s.token)

  useEffect(() => { if (token) navigate('/dashboard', { replace: true }) }, [token, navigate])

  const [selectedPlan, setSelectedPlan] = useState<PlanId>('pro')
  const [cycle, setCycle] = useState<Cycle>('mensuel')
  const [form, setForm] = useState<FormState>({ companyName: '', firstName: '', lastName: '', phone: '', email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  function updateField(field: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const { data } = await companyApi.register({
        companyNom: form.companyName,
        prenom: form.firstName,
        nom: form.lastName,
        telephone: form.phone,
        email: form.email,
        password: form.password,
      })
      setAuth(data.token, data.user, data.company)
      navigate('/dashboard')
    } catch (err: any) {
      const msg = err?.response?.data?.error
      setError(msg ?? 'Impossible de créer le compte entreprise.')
    } finally {
      setLoading(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '11px 14px', borderRadius: '10px',
    border: '1px solid var(--color-border)', background: 'var(--color-surface)',
    color: 'var(--color-text)', fontSize: '14px', outline: 'none',
    transition: 'border-color 0.15s', boxSizing: 'border-box',
  }
  const labelStyle: React.CSSProperties = { fontSize: '12px', fontWeight: 600, color: 'var(--color-text)', marginBottom: '5px', display: 'block' }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-background)', fontFamily: 'var(--font-sans)', display: 'flex', flexDirection: 'column' }}>
      <style>{`.register-grid { grid-template-columns: 1fr } @media (min-width: 768px) { .register-grid { grid-template-columns: minmax(0,1fr) minmax(0,1fr) } }`}</style>

      {/* Header */}
      <header style={{ padding: '0 clamp(20px, 4vw, 48px)', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}>
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none' }}>
          <img src="/logo.png" alt="Naatalix" style={{ height: '34px', width: 'auto' }} />
        </Link>
        <Link to="/login" style={{ fontSize: '13px', color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 600 }}>
          Déjà inscrit ? Se connecter
        </Link>
      </header>

      {/* Body */}
      <main style={{ flex: 1, padding: 'clamp(24px, 4vw, 48px) clamp(16px, 4vw, 48px)', maxWidth: '1100px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '32px' }}>

        {/* Title */}
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ fontSize: 'clamp(22px, 3vw, 32px)', fontWeight: 800, color: 'var(--color-text)', marginBottom: '8px', letterSpacing: '-0.4px' }}>
            Créer votre espace entreprise
          </h1>
          <p style={{ fontSize: '15px', color: '#22c55e', fontWeight: 600 }}>
            14 jours d'essai gratuit — aucune carte bancaire requise
          </p>
        </div>

        {/* Two columns: form + plans */}
        <div className="register-grid" style={{ display: 'grid', gap: '24px', alignItems: 'start' }}>

          {/* Form */}
          <form onSubmit={handleSubmit} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '20px', padding: '28px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <h2 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--color-text)', marginBottom: '4px' }}>Vos coordonnées</h2>

            {error && (
              <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--color-danger-bg)', border: '1px solid var(--color-danger)', color: 'var(--color-danger-text)', fontSize: '13px' }}>
                {error}
              </div>
            )}

            <div>
              <label style={labelStyle}>Nom de l'entreprise *</label>
              <input type="text" required value={form.companyName} onChange={(e) => updateField('companyName', e.target.value)} placeholder="Ex: Teranga Négoce SARL" style={inputStyle}
                onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={labelStyle}>Prénom *</label>
                <input type="text" required value={form.firstName} onChange={(e) => updateField('firstName', e.target.value)} placeholder="Awa" style={inputStyle}
                  onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                  onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')} />
              </div>
              <div>
                <label style={labelStyle}>Nom *</label>
                <input type="text" required value={form.lastName} onChange={(e) => updateField('lastName', e.target.value)} placeholder="Diallo" style={inputStyle}
                  onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                  onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')} />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Téléphone *</label>
              <PhoneInput value={form.phone} onChange={(v) => updateField('phone', v)} inputStyle={inputStyle} placeholder="77 000 00 00" />
            </div>

            <div>
              <label style={labelStyle}>Email *</label>
              <input type="email" required value={form.email} onChange={(e) => updateField('email', e.target.value)} placeholder="contact@monentreprise.sn" style={inputStyle}
                onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')} />
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px', display: 'block' }}>Utilisé pour vous connecter et recevoir les notifications importantes</span>
            </div>

            <div>
              <label style={labelStyle}>Mot de passe *</label>
              <div style={{ position: 'relative' }}>
                <input type={showPassword ? 'text' : 'password'} required value={form.password} onChange={(e) => updateField('password', e.target.value)} placeholder="8 caractères minimum" style={{ ...inputStyle, paddingRight: '44px' }}
                  onFocus={(e) => (e.target.style.borderColor = 'var(--color-primary)')}
                  onBlur={(e) => (e.target.style.borderColor = 'var(--color-border)')} />
                <button type="button" onClick={() => setShowPassword((v) => !v)}
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex', padding: '2px' }}>
                  {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading}
              style={{ marginTop: '4px', width: '100%', padding: '13px', borderRadius: '11px', border: 'none', background: 'var(--color-primary)', color: '#fff', fontSize: '15px', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.75 : 1, transition: 'opacity 0.2s' }}>
              {loading ? 'Création en cours...' : 'Créer mon compte gratuit'}
            </button>

            <p style={{ textAlign: 'center', fontSize: '11px', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
              En créant un compte, vous acceptez nos{' '}
              <Link to="/terms" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>CGU</Link>
              {' '}et notre{' '}
              <Link to="/privacy" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>politique de confidentialité</Link>.
            </p>
          </form>

          {/* Plan selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <h2 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--color-text)', marginBottom: '4px' }}>Choisissez votre plan</h2>
              <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>Modifiable à tout moment depuis vos paramètres.</p>
            </div>

            {/* Cycle toggle */}
            <div style={{ display: 'flex', gap: '4px', background: 'var(--color-border)', borderRadius: '12px', padding: '4px', width: 'fit-content' }}>
              {(['mensuel', 'annuel'] as const).map((c) => (
                <button key={c} type="button" onClick={() => setCycle(c)}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 16px', borderRadius: '8px', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', background: cycle === c ? 'var(--color-surface)' : 'transparent', color: cycle === c ? 'var(--color-primary)' : 'var(--color-text-muted)', boxShadow: cycle === c ? '0 1px 3px rgba(0,0,0,.08)' : 'none' }}>
                  {c === 'mensuel' ? 'Mensuel' : 'Annuel'}
                  {c === 'annuel' && (
                    <span style={{ fontSize: '10px', fontWeight: 700, color: '#16a34a', background: '#dcfce7', borderRadius: '100px', padding: '1px 6px' }}>−17%</span>
                  )}
                </button>
              ))}
            </div>

            {PLANS.map((plan) => {
              const active = selectedPlan === plan.id
              const prix = cycle === 'annuel' ? plan.prixAnnuel : plan.prixMensuel
              const unite = cycle === 'annuel' ? 'FCFA/an' : 'FCFA/mois'
              return (
                <button key={plan.id} type="button" onClick={() => setSelectedPlan(plan.id)}
                  style={{
                    width: '100%', textAlign: 'left', padding: '18px 20px',
                    borderRadius: '14px', cursor: 'pointer',
                    background: active ? 'var(--color-sidebar-bg)' : 'var(--color-surface)',
                    border: active ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                    transition: 'border-color 0.15s, background 0.15s',
                    position: 'relative',
                  }}>
                  {plan.popular && (
                    <div style={{ position: 'absolute', top: '-10px', left: '16px', background: 'var(--color-primary)', color: '#fff', fontSize: '10px', fontWeight: 700, padding: '2px 10px', borderRadius: '100px' }}>
                      Recommandé
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '15px', fontWeight: 700, color: active ? '#fff' : 'var(--color-text)' }}>{plan.name}</span>
                    <span style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
                      <span style={{ fontSize: '19px', fontWeight: 800, color: active ? '#fff' : 'var(--color-text)' }}>{fmtPrice(prix)}</span>
                      <span style={{ fontSize: '11px', color: active ? 'rgba(255,255,255,0.45)' : 'var(--color-text-muted)' }}>{unite}</span>
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: active ? 'rgba(255,255,255,0.45)' : 'var(--color-text-muted)', marginBottom: '10px' }}>{plan.limits}</div>
                  <ul style={{ display: 'flex', flexDirection: 'column', gap: '5px', padding: 0, listStyle: 'none' }}>
                    {plan.features.map((f, i) => (
                      <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px', color: active ? 'rgba(255,255,255,0.7)' : 'var(--color-text-secondary)' }}>
                        <CheckCircle size={13} weight="fill" style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                        {f}
                      </li>
                    ))}
                  </ul>
                </button>
              )
            })}
          </div>
        </div>
      </main>
    </div>
  )
}
