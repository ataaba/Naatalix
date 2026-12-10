import { useState, FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { backofficeApi, type AdminStaff, type CreateStaffPayload } from '@/lib/adminApi'
import { useAdminAuthStore } from '@/store/adminAuthStore'

type Confirm2FAReset = { staff: AdminStaff }

const ACCENT = '#0d9488'
const BORDER = '#e9edf5'

function fmtDate(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}

const ROLE_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  superadmin: { label: 'Super Admin', bg: '#faf5ff', color: '#7c3aed' },
  support:    { label: 'Support',     bg: '#eff6ff', color: '#3b82f6' },
  readonly:   { label: 'Lecture',     bg: '#f1f5f9', color: '#475569' },
}

const STATUT_BADGE: Record<string, { bg: string; color: string }> = {
  actif:    { bg: '#dcfce7', color: '#16a34a' },
  suspendu: { bg: '#fee2e2', color: '#ef4444' },
}

const PLATFORM_ROLES: CreateStaffPayload['platformRole'][] = ['support', 'readonly', 'superadmin']

type ConfirmToggle = { staff: AdminStaff; newStatut: 'actif' | 'suspendu' }

export default function AdminStaffPage() {
  const qc = useQueryClient()
  const { staffName: myName, platformRole: myRole } = useAdminAuthStore()

  const [showCreate, setShowCreate] = useState(false)
  const [confirmToggle, setConfirmToggle] = useState<ConfirmToggle | null>(null)
  const [confirm2FA, setConfirm2FA] = useState<Confirm2FAReset | null>(null)
  const [reset2FADone, setReset2FADone] = useState<number | null>(null)

  // Form state
  const [nom, setNom] = useState('')
  const [prenom, setPrenom] = useState('')
  const [telephone, setTelephone] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [platformRole, setPlatformRole] = useState<CreateStaffPayload['platformRole']>('support')
  const [formError, setFormError] = useState('')

  const { data: staffList, isLoading } = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => backofficeApi.listStaff().then(r => r.data),
  })

  const createMut = useMutation({
    mutationFn: (data: CreateStaffPayload) => backofficeApi.createStaff(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-staff'] })
      setShowCreate(false)
      resetForm()
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setFormError(msg || 'Une erreur est survenue.')
    },
  })

  const statusMut = useMutation({
    mutationFn: ({ id, statut }: { id: number; statut: 'actif' | 'suspendu' }) =>
      backofficeApi.setStaffStatus(id, statut),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-staff'] })
      setConfirmToggle(null)
    },
  })

  const reset2FAMut = useMutation({
    mutationFn: (id: number) => backofficeApi.resetStaff2FA(id),
    onSuccess: (_, id) => {
      setConfirm2FA(null)
      setReset2FADone(id)
      setTimeout(() => setReset2FADone(null), 3000)
    },
  })

  function resetForm() {
    setNom(''); setPrenom(''); setTelephone(''); setPassword('')
    setPlatformRole('support'); setFormError(''); setShowPass(false)
  }

  function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (password.length < 10) { setFormError('Le mot de passe doit faire au moins 10 caractères.'); return }
    setFormError('')
    createMut.mutate({ nom, prenom, telephone, password, platformRole })
  }

  return (
    <>
      <style>{`
        .st-table { width:100%; border-collapse:collapse; }
        .st-table th { padding:10px 14px; text-align:left; font-size:11px; font-weight:600; color:#94a3b8; text-transform:uppercase; letter-spacing:.5px; border-bottom:1px solid ${BORDER}; background:#f8fafc; }
        .st-table td { padding:13px 14px; font-size:14px; color:#334155; border-bottom:1px solid ${BORDER}; vertical-align:middle; }
        .st-table tr:last-child td { border-bottom:none; }
        .st-table tbody tr:hover td { background:#f8fafc; }
        .st-btn { padding:5px 12px; border-radius:6px; border:none; font-size:12px; font-weight:500; cursor:pointer; transition:opacity .15s; }
        .st-btn:hover { opacity:.85; }
        .st-btn:disabled { opacity:.4; cursor:not-allowed; }
        .st-label { display:block; font-size:13px; font-weight:500; color:#475569; margin-bottom:6px; }
        .st-input { width:100%; padding:9px 13px; border-radius:8px; border:1.5px solid ${BORDER}; font-size:14px; color:#1e293b; background:#f8fafc; outline:none; box-sizing:border-box; transition:border-color .15s; }
        .st-input:focus { border-color:${ACCENT}; background:#fff; }
        .st-select { width:100%; padding:9px 13px; border-radius:8px; border:1.5px solid ${BORDER}; font-size:14px; color:#1e293b; background:#fff; outline:none; cursor:pointer; }
        .st-pass-wrap { position:relative; }
        .st-pass-wrap .st-input { padding-right:40px; }
        .st-eye { position:absolute; right:11px; top:50%; transform:translateY(-50%); border:none; background:none; cursor:pointer; color:#94a3b8; padding:2px; }
        .st-sk { background:linear-gradient(90deg,#f1f5f9 25%,#e9edf5 50%,#f1f5f9 75%); background-size:200% 100%; animation:stsk 1.4s infinite; border-radius:5px; }
        @keyframes stsk { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
      `}</style>

      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20, flexWrap:'wrap', gap:12 }}>
        <div>
          <div style={{ fontSize:20, fontWeight:700, color:'#0f172a' }}>Personnel ATAABA</div>
          <div style={{ fontSize:13, color:'#94a3b8', marginTop:2 }}>Comptes staff avec accès au back-office</div>
        </div>
        <button
          onClick={() => { setShowCreate(true); resetForm() }}
          style={{ display:'flex', alignItems:'center', gap:7, padding:'9px 16px', borderRadius:8, border:'none', background:ACCENT, color:'#fff', fontSize:13, fontWeight:600, cursor:'pointer' }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Nouveau membre
        </button>
      </div>

      {/* Table */}
      <div style={{ background:'#fff', borderRadius:12, border:`1px solid ${BORDER}`, overflow:'hidden' }}>
        <div style={{ overflowX:'auto', scrollbarWidth:'none' }}>
          <table className="st-table" style={{ minWidth:580 }}>
            <thead>
              <tr><th>Membre</th><th>Rôle</th><th>Téléphone</th><th>Depuis</th><th>Statut</th><th style={{ textAlign:'right' }}>Actions</th></tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({length:3}).map((_,i) => <tr key={i}>{Array.from({length:6}).map((__,j) => <td key={j}><div className="st-sk" style={{ height:14, width:j===0?'70%':'50%' }} /></td>)}</tr>)
                : !staffList || (staffList as AdminStaff[]).length === 0
                  ? <tr><td colSpan={6} style={{ textAlign:'center', color:'#94a3b8', padding:'40px 0' }}>Aucun membre staff</td></tr>
                  : (staffList as AdminStaff[]).map(s => {
                    const rb = ROLE_BADGE[s.platformRole] ?? ROLE_BADGE.readonly
                    const sb = STATUT_BADGE[s.statut] ?? STATUT_BADGE.actif
                    const isMe = myName && (`${s.prenom} ${s.nom}` === myName || s.nom === myName)
                    return (
                      <tr key={s.id}>
                        <td>
                          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                            <div style={{ width:34, height:34, borderRadius:'50%', background:`${ACCENT}18`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:700, color:ACCENT, flexShrink:0 }}>
                              {s.prenom?.charAt(0)}{s.nom?.charAt(0)}
                            </div>
                            <div>
                              <div style={{ fontWeight:600, color:'#1e293b', fontSize:13 }}>
                                {s.prenom} {s.nom}
                                {isMe && <span style={{ marginLeft:6, fontSize:11, padding:'1px 7px', borderRadius:10, background:`${ACCENT}18`, color:ACCENT, fontWeight:600 }}>moi</span>}
                              </div>
                              {s.email && <div style={{ fontSize:11, color:'#94a3b8' }}>{s.email}</div>}
                            </div>
                          </div>
                        </td>
                        <td><span style={{ padding:'2px 10px', borderRadius:20, background:rb.bg, color:rb.color, fontSize:12, fontWeight:600 }}>{rb.label}</span></td>
                        <td style={{ fontSize:13, color:'#64748b' }}>{s.telephone}</td>
                        <td style={{ fontSize:13, color:'#64748b' }}>{fmtDate(s.createdAt)}</td>
                        <td><span style={{ padding:'2px 10px', borderRadius:20, background:sb.bg, color:sb.color, fontSize:12, fontWeight:600, textTransform:'capitalize' }}>{s.statut}</span></td>
                        <td style={{ textAlign:'right' }}>
                          <div style={{ display:'flex', gap:6, justifyContent:'flex-end', flexWrap:'wrap' }}>
                            {!isMe && (
                              s.statut === 'suspendu'
                                ? <button className="st-btn" style={{ background:'#dcfce7', color:'#16a34a' }} onClick={() => setConfirmToggle({ staff:s, newStatut:'actif' })}>Réactiver</button>
                                : <button className="st-btn" style={{ background:'#fee2e2', color:'#ef4444' }} onClick={() => setConfirmToggle({ staff:s, newStatut:'suspendu' })}>Suspendre</button>
                            )}
                            {!isMe && myRole === 'superadmin' && (
                              reset2FADone === s.id
                                ? <span style={{ fontSize:11, padding:'3px 9px', borderRadius:10, background:'#dcfce7', color:'#16a34a' }}>2FA réinitialisée</span>
                                : <button className="st-btn" style={{ background:'#f1f5f9', color:'#475569' }} onClick={() => setConfirm2FA({ staff:s })}>Réinit. 2FA</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
              }
            </tbody>
          </table>
        </div>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div style={{ position:'fixed', inset:0, zIndex:100, background:'rgba(0,0,0,.45)', backdropFilter:'blur(4px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={() => !createMut.isPending && setShowCreate(false)}>
          <div onClick={e => e.stopPropagation()} style={{ background:'#fff', borderRadius:14, padding:'28px', width:'100%', maxWidth:460, boxShadow:'0 20px 60px rgba(0,0,0,.15)', maxHeight:'90vh', overflowY:'auto' }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
              <div style={{ fontWeight:700, fontSize:17, color:'#0f172a' }}>Nouveau membre staff</div>
              <button onClick={() => setShowCreate(false)} style={{ border:'none', background:'none', cursor:'pointer', color:'#94a3b8', padding:4 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>

            {formError && (
              <div style={{ display:'flex', gap:8, padding:'10px 12px', borderRadius:8, background:'#fef2f2', border:'1px solid #fecaca', color:'#b91c1c', fontSize:13, marginBottom:16 }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0, marginTop:1 }}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                {formError}
              </div>
            )}

            <form onSubmit={handleCreate} style={{ display:'flex', flexDirection:'column', gap:14 }}>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                <div>
                  <label className="st-label" htmlFor="st-prenom">Prénom</label>
                  <input id="st-prenom" className="st-input" value={prenom} onChange={e => setPrenom(e.target.value)} required />
                </div>
                <div>
                  <label className="st-label" htmlFor="st-nom">Nom</label>
                  <input id="st-nom" className="st-input" value={nom} onChange={e => setNom(e.target.value)} required />
                </div>
              </div>
              <div>
                <label className="st-label" htmlFor="st-tel">Téléphone</label>
                <input id="st-tel" type="tel" className="st-input" placeholder="77 000 00 00" value={telephone} onChange={e => setTelephone(e.target.value)} required />
              </div>
              <div>
                <label className="st-label" htmlFor="st-role">Rôle plateforme</label>
                <select id="st-role" className="st-select" value={platformRole} onChange={e => setPlatformRole(e.target.value as CreateStaffPayload['platformRole'])}>
                  {PLATFORM_ROLES.map(r => <option key={r} value={r}>{ROLE_BADGE[r]?.label ?? r}</option>)}
                </select>
                <div style={{ fontSize:12, color:'#94a3b8', marginTop:5 }}>
                  {platformRole === 'superadmin' && 'Accès total : lecture + écriture + gestion staff'}
                  {platformRole === 'support' && 'Lecture + tickets + membres des entreprises'}
                  {platformRole === 'readonly' && 'Lecture seule : stats, entreprises, audit'}
                </div>
              </div>
              <div>
                <label className="st-label" htmlFor="st-pass">Mot de passe (min. 10 caractères)</label>
                <div className="st-pass-wrap">
                  <input id="st-pass" type={showPass ? 'text' : 'password'} className="st-input" value={password} onChange={e => setPassword(e.target.value)} required minLength={10} />
                  <button type="button" className="st-eye" onClick={() => setShowPass(v => !v)}>
                    {showPass
                      ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                      : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    }
                  </button>
                </div>
              </div>
              <div style={{ display:'flex', gap:10, justifyContent:'flex-end', marginTop:4 }}>
                <button type="button" onClick={() => setShowCreate(false)} disabled={createMut.isPending}
                  style={{ padding:'9px 18px', borderRadius:8, border:`1.5px solid ${BORDER}`, background:'#fff', fontSize:14, fontWeight:500, color:'#475569', cursor:'pointer' }}>
                  Annuler
                </button>
                <button type="submit" disabled={createMut.isPending}
                  style={{ padding:'9px 18px', borderRadius:8, border:'none', background:ACCENT, color:'#fff', fontSize:14, fontWeight:600, cursor:'pointer', opacity:createMut.isPending?.7:1 }}>
                  {createMut.isPending ? 'Création…' : 'Créer le compte'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2FA reset confirmation modal */}
      {confirm2FA && (
        <div style={{ position:'fixed', inset:0, zIndex:100, background:'rgba(0,0,0,.45)', backdropFilter:'blur(4px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={() => !reset2FAMut.isPending && setConfirm2FA(null)}>
          <div onClick={e => e.stopPropagation()} style={{ background:'#fff', borderRadius:14, padding:'28px', width:'100%', maxWidth:380, boxShadow:'0 20px 60px rgba(0,0,0,.15)' }}>
            <div style={{ fontWeight:700, fontSize:16, color:'#0f172a', marginBottom:8 }}>Réinitialiser la 2FA</div>
            <div style={{ fontSize:14, color:'#475569', lineHeight:1.5, marginBottom:22 }}>
              La 2FA de <strong>{confirm2FA.staff.prenom} {confirm2FA.staff.nom}</strong> sera désactivée. Ils devront la reconfigurer à la prochaine connexion.
            </div>
            {reset2FAMut.isError && (
              <div style={{ padding:'8px 12px', borderRadius:7, background:'#fef2f2', color:'#dc2626', fontSize:13, marginBottom:14 }}>
                Une erreur est survenue.
              </div>
            )}
            <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
              <button onClick={() => setConfirm2FA(null)} disabled={reset2FAMut.isPending}
                style={{ padding:'9px 18px', borderRadius:8, border:`1.5px solid ${BORDER}`, background:'#fff', fontSize:14, fontWeight:500, color:'#475569', cursor:'pointer' }}>Annuler</button>
              <button onClick={() => reset2FAMut.mutate(confirm2FA.staff.id)} disabled={reset2FAMut.isPending}
                style={{ padding:'9px 18px', borderRadius:8, border:'none', fontSize:14, fontWeight:600, cursor:'pointer', background:'#f59e0b', color:'#fff', opacity:reset2FAMut.isPending?.7:1 }}>
                {reset2FAMut.isPending ? 'En cours…' : 'Réinitialiser'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm toggle modal */}
      {confirmToggle && (
        <div style={{ position:'fixed', inset:0, zIndex:100, background:'rgba(0,0,0,.45)', backdropFilter:'blur(4px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={() => !statusMut.isPending && setConfirmToggle(null)}>
          <div onClick={e => e.stopPropagation()} style={{ background:'#fff', borderRadius:14, padding:'28px', width:'100%', maxWidth:380, boxShadow:'0 20px 60px rgba(0,0,0,.15)' }}>
            <div style={{ fontWeight:700, fontSize:16, color:'#0f172a', marginBottom:8 }}>
              {confirmToggle.newStatut === 'suspendu' ? 'Suspendre ce compte' : 'Réactiver ce compte'}
            </div>
            <div style={{ fontSize:14, color:'#475569', lineHeight:1.5, marginBottom:22 }}>
              {confirmToggle.newStatut === 'suspendu'
                ? <><strong>{confirmToggle.staff.prenom} {confirmToggle.staff.nom}</strong> ne pourra plus se connecter au back-office.</>
                : <><strong>{confirmToggle.staff.prenom} {confirmToggle.staff.nom}</strong> retrouvera accès au back-office.</>
              }
            </div>
            <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
              <button onClick={() => setConfirmToggle(null)} disabled={statusMut.isPending}
                style={{ padding:'9px 18px', borderRadius:8, border:`1.5px solid ${BORDER}`, background:'#fff', fontSize:14, fontWeight:500, color:'#475569', cursor:'pointer' }}>Annuler</button>
              <button onClick={() => statusMut.mutate({ id:confirmToggle.staff.id, statut:confirmToggle.newStatut })} disabled={statusMut.isPending}
                style={{ padding:'9px 18px', borderRadius:8, border:'none', fontSize:14, fontWeight:600, cursor:'pointer', background:confirmToggle.newStatut==='suspendu'?'#ef4444':'#16a34a', color:'#fff', opacity:statusMut.isPending?.7:1 }}>
                {statusMut.isPending ? 'En cours…' : confirmToggle.newStatut === 'suspendu' ? 'Suspendre' : 'Réactiver'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
