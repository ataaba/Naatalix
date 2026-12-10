import { useState, FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAdminAuthStore } from '@/store/adminAuthStore'
import { backofficeApi } from '@/lib/adminApi'

const S = {
  sidebarBg: '#011916',
  sidebarHover: '#0f3330',
  accent: '#0d9488',
  accentLight: '#5eead4',
  textMuted: '#94a3b8',
  border: '#e9edf5',
  pageBg: '#f8fafc',
  headerBg: '#ffffff',
}

function NavItem({ to, label, icon }: { to: string; label: string; icon: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) => `adl-nav-item${isActive ? ' active' : ''}`}
    >
      {icon}
      {label}
    </NavLink>
  )
}

const PAGE_TITLES: Record<string, string> = {
  '/dashboard':  'Tableau de bord',
  '/companies':  'Entreprises',
  '/staff':      'Personnel ATAABA',
  '/plans':      'Plans d\'abonnement',
  '/tickets':    'Tickets support',
  '/audit-logs':    'Journal d\'audit',
  '/integrations':  'Intégrations',
}

type TwoFAStep = 'idle' | 'qr' | 'confirm' | 'disable'

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [twoFAStep, setTwoFAStep] = useState<TwoFAStep>('idle')
  const [qrData, setQrData] = useState<{ otpauthUrl: string; qrCodeDataUrl: string } | null>(null)
  const [twoFACode, setTwoFACode] = useState('')
  const [twoFAErr, setTwoFAErr] = useState('')
  const [twoFASuccess, setTwoFASuccess] = useState('')
  const { staffName, platformRole, clearToken } = useAdminAuthStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const pageTitle = Object.entries(PAGE_TITLES)
    .find(([k]) => pathname.startsWith(k))?.[1] ?? 'Back-Office'

  const initials = staffName
    ? staffName.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
    : 'AD'

  function handleLogout() {
    clearToken()
    navigate('/login')
  }

  const setupMut = useMutation({
    mutationFn: () => backofficeApi.setup2FA(),
    onSuccess: (data) => { setQrData(data); setTwoFAStep('qr'); setTwoFAErr('') },
    onError: () => setTwoFAErr('Erreur lors de la génération du QR code.'),
  })

  const confirmMut = useMutation({
    mutationFn: (code: string) => backofficeApi.confirm2FA(code),
    onSuccess: () => { setTwoFAStep('idle'); setTwoFASuccess('2FA activée avec succès.'); setTwoFACode(''); setTimeout(() => setTwoFASuccess(''), 4000) },
    onError: () => setTwoFAErr('Code invalide. Réessayez.'),
  })

  const disableMut = useMutation({
    mutationFn: (code: string) => backofficeApi.disable2FA(code),
    onSuccess: () => { setTwoFAStep('idle'); setTwoFASuccess('2FA désactivée.'); setTwoFACode(''); setTimeout(() => setTwoFASuccess(''), 4000) },
    onError: () => setTwoFAErr('Code invalide. Réessayez.'),
  })

  function openSetup() { setTwoFAStep('qr'); setTwoFAErr(''); setTwoFACode(''); setupMut.mutate() }
  function openDisable() { setTwoFAStep('disable'); setTwoFAErr(''); setTwoFACode('') }
  function closeTwoFA() { setTwoFAStep('idle'); setTwoFAErr(''); setTwoFACode(''); setQrData(null) }

  function handle2FASubmit(e: FormEvent) {
    e.preventDefault()
    setTwoFAErr('')
    if (twoFAStep === 'confirm') confirmMut.mutate(twoFACode)
    else if (twoFAStep === 'disable') disableMut.mutate(twoFACode)
  }

  return (
    <>
      <style>{`
        .adl-nav-item {
          display: flex; align-items: center; gap: 10px;
          padding: 9px 14px; border-radius: 8px; cursor: pointer;
          text-decoration: none; font-size: 14px; font-weight: 500;
          color: ${S.textMuted}; transition: background 0.15s, color 0.15s;
        }
        .adl-nav-item:hover { background: ${S.sidebarHover}; color: #e2e8f0; }
        .adl-nav-item.active { background: rgba(13,148,136,0.18); color: ${S.accentLight}; }
        .adl-nav-item.active svg { color: ${S.accentLight}; }
        @media (max-width: 768px) {
          .adl-sidebar { transform: translateX(-100%); transition: transform 0.25s; }
          .adl-sidebar.open { transform: translateX(0); }
          .adl-main { margin-left: 0 !important; }
          .adl-menu-btn { display: flex !important; }
          .adl-overlay { display: block !important; }
        }
      `}</style>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 40 }}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`adl-sidebar${sidebarOpen ? ' open' : ''}`}
        style={{
          position: 'fixed', top: 0, left: 0, bottom: 0, width: 240,
          background: S.sidebarBg, display: 'flex', flexDirection: 'column',
          zIndex: 50, borderRight: '1px solid #0f3330',
        }}
      >
        {/* Logo */}
        <div style={{ padding: '16px 18px 14px', borderBottom: '1px solid #0f3330' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/logo.png" alt="Naatalix" style={{ height: 36, width: 'auto', flexShrink: 0 }} />
            <div style={{ color: S.textMuted, fontSize: 11, letterSpacing: '0.5px', paddingTop: 2 }}>BACK-OFFICE</div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '14px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ color: S.textMuted, fontSize: 10, fontWeight: 600, letterSpacing: '0.8px', padding: '4px 14px 8px', textTransform: 'uppercase' }}>
            Supervision
          </div>

          <NavItem to="/dashboard" label="Tableau de bord" icon={
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
              <rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
            </svg>
          } />

          <NavItem to="/companies" label="Entreprises" icon={
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5"/>
            </svg>
          } />

          {(platformRole === 'superadmin' || platformRole === 'support') && (
            <>
              <NavItem to="/tickets" label="Tickets support" icon={
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              } />
              <NavItem to="/integrations" label="Intégrations" icon={
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
                </svg>
              } />
            </>
          )}

          {platformRole === 'superadmin' && (
            <>
              <div style={{ color: S.textMuted, fontSize: 10, fontWeight: 600, letterSpacing: '0.8px', padding: '12px 14px 8px', textTransform: 'uppercase' }}>
                Administration
              </div>
              <NavItem to="/plans" label="Plans" icon={
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>
                </svg>
              } />
              <NavItem to="/staff" label="Personnel ATAABA" icon={
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                </svg>
              } />
              <NavItem to="/audit-logs" label="Journal d'audit" icon={
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                </svg>
              } />
            </>
          )}
        </nav>

        {/* User + Logout */}
        <div style={{ padding: '14px 10px', borderTop: '1px solid #0f3330' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', marginBottom: 4 }}>
            <div style={{
              width: 32, height: 32, borderRadius: '50%', background: S.accent, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, fontWeight: 700, color: 'white',
            }}>
              {initials}
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {staffName || 'Admin'}
              </div>
              <div style={{ color: S.textMuted, fontSize: 11, textTransform: 'capitalize' }}>
                {platformRole || 'staff'}
              </div>
            </div>
          </div>
          {twoFASuccess && (
            <div style={{ padding: '6px 14px', fontSize: 11, color: '#16a34a', background: 'rgba(22,163,74,0.1)', borderRadius: 6, marginBottom: 4 }}>
              {twoFASuccess}
            </div>
          )}
          <button
            onClick={openSetup}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 14px', borderRadius: 8, border: 'none',
              background: 'transparent', cursor: 'pointer',
              color: S.textMuted, fontSize: 13, fontWeight: 500,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = S.sidebarHover)}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>
            </svg>
            Configurer 2FA
          </button>
          <button
            onClick={openDisable}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 14px', borderRadius: 8, border: 'none',
              background: 'transparent', cursor: 'pointer',
              color: S.textMuted, fontSize: 13, fontWeight: 500,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = S.sidebarHover)}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>
              <line x1="4" y1="4" x2="20" y2="20"/>
            </svg>
            Désactiver 2FA
          </button>
          <button
            onClick={handleLogout}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 14px', borderRadius: 8, border: 'none',
              background: 'transparent', cursor: 'pointer',
              color: '#ef4444', fontSize: 13, fontWeight: 500,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(239,68,68,0.1)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main */}
      <div
        className="adl-main"
        style={{ marginLeft: 240, minHeight: '100vh', background: S.pageBg, display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <header style={{
          position: 'sticky', top: 0, zIndex: 30,
          background: S.headerBg, borderBottom: `1px solid ${S.border}`,
          height: 60, display: 'flex', alignItems: 'center',
          padding: '0 24px', gap: 12,
        }}>
          <button
            className="adl-menu-btn"
            onClick={() => setSidebarOpen(true)}
            style={{ display: 'none', border: 'none', background: 'none', cursor: 'pointer', padding: 6, borderRadius: 6, color: '#475569' }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>

          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#1e293b' }}>{pageTitle}</div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>Naatalix Back-Office</div>
          </div>

          <div style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '5px 12px', borderRadius: 20,
            background: 'rgba(13,148,136,0.08)', border: '1px solid rgba(13,148,136,0.2)',
          }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: S.accent }} />
            <span style={{ fontSize: 12, fontWeight: 500, color: S.accent }}>ATAABA Staff</span>
          </div>
        </header>

        <main style={{ flex: 1, padding: 'clamp(16px, 3vw, 28px)' }}>
          <Outlet />
        </main>
      </div>

      {/* 2FA self-service modal */}
      {twoFAStep !== 'idle' && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
          onClick={closeTwoFA}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 28, width: '100%', maxWidth: 420, boxShadow: '0 20px 60px rgba(0,0,0,.18)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
              <div style={{ fontWeight: 700, fontSize: 16, color: '#0f172a' }}>
                {twoFAStep === 'qr' || twoFAStep === 'confirm' ? 'Activer la double authentification' : 'Désactiver la 2FA'}
              </div>
              <button onClick={closeTwoFA} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', padding: 4 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>

            {setupMut.isPending && twoFAStep === 'qr' && (
              <div style={{ textAlign: 'center', color: '#94a3b8', padding: '20px 0' }}>Génération en cours…</div>
            )}

            {twoFAStep === 'qr' && qrData && (
              <>
                <p style={{ fontSize: 13, color: '#475569', marginBottom: 16, lineHeight: 1.5 }}>
                  Scannez ce QR code avec <strong>Google Authenticator</strong> ou <strong>Authy</strong>, puis entrez le code affiché pour activer la 2FA.
                </p>
                <div style={{ textAlign: 'center', marginBottom: 16 }}>
                  <img src={qrData.qrCodeDataUrl} alt="QR Code 2FA" style={{ width: 180, height: 180, borderRadius: 8 }} />
                </div>
                <button onClick={() => { setTwoFAStep('confirm'); setTwoFAErr('') }}
                  style={{ width: '100%', padding: '10px', borderRadius: 8, border: 'none', background: S.accent, color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                  J'ai scanné — entrer le code
                </button>
              </>
            )}

            {(twoFAStep === 'confirm' || twoFAStep === 'disable') && (
              <form onSubmit={handle2FASubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <p style={{ fontSize: 13, color: '#475569', margin: 0, lineHeight: 1.5 }}>
                  {twoFAStep === 'confirm'
                    ? "Entrez le code à 6 chiffres affiché dans votre application d'authentification."
                    : 'Entrez votre code TOTP actuel pour confirmer la désactivation.'}
                </p>
                {twoFAErr && (
                  <div style={{ padding: '8px 12px', borderRadius: 7, background: '#fef2f2', color: '#dc2626', fontSize: 13 }}>{twoFAErr}</div>
                )}
                <input
                  type="text" inputMode="numeric" maxLength={6} placeholder="000000" value={twoFACode}
                  onChange={e => setTwoFACode(e.target.value.replace(/\D/g, ''))}
                  style={{ padding: '11px 14px', borderRadius: 8, border: '1.5px solid #e9edf5', fontSize: 22, letterSpacing: 8, textAlign: 'center', color: '#1e293b', outline: 'none' }}
                  autoFocus
                />
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button type="button" onClick={closeTwoFA} style={{ padding: '9px 18px', borderRadius: 8, border: '1.5px solid #e9edf5', background: '#fff', fontSize: 14, fontWeight: 500, color: '#475569', cursor: 'pointer' }}>
                    Annuler
                  </button>
                  <button type="submit" disabled={twoFACode.length !== 6 || confirmMut.isPending || disableMut.isPending}
                    style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: twoFAStep === 'disable' ? '#ef4444' : S.accent, color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: (twoFACode.length !== 6) ? 0.5 : 1 }}>
                    {(confirmMut.isPending || disableMut.isPending) ? 'Vérification…' : twoFAStep === 'confirm' ? 'Activer' : 'Désactiver'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
