import { useState, useEffect, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAdminAuthStore } from '@/store/adminAuthStore'
import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

function decodeJwt(token: string): Record<string, unknown> {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(b64)) as Record<string, unknown>
  } catch {
    return {}
  }
}

export default function AdminLoginPage() {
  const navigate = useNavigate()
  const { token, setToken } = useAdminAuthStore()

  const [telephone, setTelephone] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (token) {
      const p = decodeJwt(token)
      if (p.role === 'ataaba_staff') navigate('/dashboard', { replace: true })
    }
  }, [token, navigate])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!telephone.trim() || !password) return
    setLoading(true)
    setError('')
    try {
      const res = await axios.post<{ token: string }>(`${BASE_URL}/backoffice/auth/login`, {
        telephone: telephone.trim(),
        password,
      })
      const newToken = res.data.token
      setToken(newToken)
      navigate('/dashboard', { replace: true })
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setError(msg || 'Identifiants invalides.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <style>{`
        .al-page { min-height:100vh; display:flex; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; }
        .al-left {
          width:42%; background:#011916;
          display:flex; flex-direction:column; justify-content:space-between;
          padding:clamp(32px,5vw,60px); position:relative; overflow:hidden;
        }
        .al-right {
          flex:1; background:#f8fafc;
          display:flex; align-items:center; justify-content:center;
          padding:clamp(24px,5vw,48px);
        }
        .al-glow {
          position:absolute; bottom:-60px; right:-60px; width:300px; height:300px;
          border-radius:50%; pointer-events:none;
          background:radial-gradient(circle,rgba(13,148,136,.15) 0%,transparent 70%);
        }
        .al-feature { display:flex; align-items:flex-start; gap:12px; padding:14px 0; border-bottom:1px solid rgba(255,255,255,.06); }
        .al-feature:last-child { border-bottom:none; }
        .al-icon { width:36px; height:36px; border-radius:8px; background:rgba(13,148,136,.2); display:flex; align-items:center; justify-content:center; flex-shrink:0; }
        .al-card { background:#fff; border-radius:16px; padding:clamp(28px,4vw,40px); width:100%; max-width:420px; box-shadow:0 4px 24px rgba(0,0,0,.07); }
        .al-label { display:block; font-size:13px; font-weight:500; color:#475569; margin-bottom:6px; }
        .al-input {
          width:100%; padding:10px 14px; border-radius:8px;
          border:1.5px solid #e2e8f0; font-size:14px; color:#1e293b;
          background:#f8fafc; outline:none; box-sizing:border-box; transition:border-color .15s;
        }
        .al-input:focus { border-color:#0d9488; background:#fff; }
        .al-pass { position:relative; }
        .al-pass .al-input { padding-right:42px; }
        .al-eye { position:absolute; right:12px; top:50%; transform:translateY(-50%); border:none; background:none; cursor:pointer; color:#94a3b8; padding:2px; }
        .al-eye:hover { color:#475569; }
        .al-btn {
          width:100%; padding:11px 20px; border-radius:8px; border:none; cursor:pointer;
          font-size:14px; font-weight:600; background:#0d9488; color:#fff;
          display:flex; align-items:center; justify-content:center; gap:8px;
          transition:background .15s;
        }
        .al-btn:hover:not(:disabled) { background:#0a7c72; }
        .al-btn:disabled { opacity:.6; cursor:not-allowed; }
        .al-error { display:flex; align-items:flex-start; gap:8px; padding:10px 12px; border-radius:8px; background:#fef2f2; border:1px solid #fecaca; color:#b91c1c; font-size:13px; line-height:1.4; }
        @keyframes spin { to { transform:rotate(360deg); } }
        @media (max-width:768px) { .al-left { display:none !important; } }
      `}</style>

      <div className="al-page">
        {/* Left panel */}
        <div className="al-left">
          <div className="al-glow" />
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:48 }}>
              <img src="/logo.png" alt="Naatalix" style={{ height:48, width:'auto' }} />
              <div style={{ display:'inline-block', padding:'1px 8px', borderRadius:4, background:'rgba(13,148,136,.3)', border:'1px solid rgba(13,148,136,.5)', color:'#5eead4', fontSize:10, fontWeight:700, letterSpacing:'1px' }}>
                BACK-OFFICE
              </div>
            </div>

            <div style={{ color:'#f1f5f9', fontSize:'clamp(20px,2.5vw,26px)', fontWeight:700, lineHeight:1.3, marginBottom:8 }}>
              Supervision de la plateforme
            </div>
            <div style={{ color:'#94a3b8', fontSize:14, lineHeight:1.6, marginBottom:36 }}>
              Accès réservé au personnel ATAABA. Toutes les actions sont auditées.
            </div>

            {[
              { title:'Gestion des entreprises', desc:'Supervision, suspension, plans tarifaires',
                icon:<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#5eead4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5"/></svg> },
              { title:'Utilisateurs multi-tenant', desc:'Vue cross-company sur tous les comptes',
                icon:<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#5eead4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg> },
              { title:'Journalisation complète', desc:'Audit log immuable de toute action staff',
                icon:<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#5eead4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> },
            ].map((f) => (
              <div key={f.title} className="al-feature">
                <div className="al-icon">{f.icon}</div>
                <div>
                  <div style={{ color:'#e2e8f0', fontWeight:600, fontSize:14, marginBottom:2 }}>{f.title}</div>
                  <div style={{ color:'#64748b', fontSize:12, lineHeight:1.5 }}>{f.desc}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ color:'#475569', fontSize:12 }}>ATAABA Technologies — Naatalix v2.0</div>
        </div>

        {/* Right form */}
        <div className="al-right">
          <div className="al-card">
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:28 }}>
              <img src="/logo.png" alt="Naatalix" style={{ height:38, width:'auto' }} />
              <div style={{ fontSize:10, color:'#94a3b8', letterSpacing:'0.5px' }}>BACK-OFFICE</div>
            </div>

            <div style={{ marginBottom:24 }}>
              <div style={{ fontSize:'clamp(18px,2.5vw,22px)', fontWeight:700, color:'#0f172a', marginBottom:6 }}>Accès Back-Office</div>
              <div style={{ fontSize:13, color:'#64748b' }}>Connectez-vous avec vos identifiants ATAABA Staff</div>
            </div>

            {error && (
              <div className="al-error" style={{ marginBottom:20 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0, marginTop:1 }}>
                  <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:18 }}>
              <div>
                <label className="al-label" htmlFor="tel">Téléphone</label>
                <input id="tel" type="tel" className="al-input" placeholder="77 000 00 00"
                  value={telephone} onChange={(e) => setTelephone(e.target.value)} required />
              </div>
              <div>
                <label className="al-label" htmlFor="pass">Mot de passe</label>
                <div className="al-pass">
                  <input id="pass" type={showPass ? 'text' : 'password'} className="al-input"
                    placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <button type="button" className="al-eye" onClick={() => setShowPass(v => !v)} aria-label="Afficher">
                    {showPass
                      ? <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                      : <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    }
                  </button>
                </div>
              </div>
              <button type="submit" className="al-btn" disabled={loading} style={{ marginTop:4 }}>
                {loading
                  ? <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation:'spin .8s linear infinite' }}><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>Connexion en cours…</>
                  : <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>Se connecter</>
                }
              </button>
            </form>

            <div style={{ marginTop:24, padding:'10px 14px', borderRadius:8, background:'#f8fafc', border:'1px solid #e2e8f0', display:'flex', gap:8 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0, marginTop:1 }}>
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <span style={{ color:'#94a3b8', fontSize:12, lineHeight:1.5 }}>Accès restreint au personnel ATAABA habilité.</span>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
