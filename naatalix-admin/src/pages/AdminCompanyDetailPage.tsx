import { useState, FormEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { backofficeApi, type AdminMember, type SubscriptionHistoryEntry } from '@/lib/adminApi'
import { useAdminAuthStore } from '@/store/adminAuthStore'

const ACCENT = '#0d9488'
const BORDER = '#e9edf5'

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}

const STATUT: Record<string, { label: string; bg: string; color: string }> = {
  actif:    { label: 'Actif',    bg: '#dcfce7', color: '#16a34a' },
  suspendu: { label: 'Suspendu', bg: '#fee2e2', color: '#ef4444' },
  expire:   { label: 'Expiré',   bg: '#fef9c3', color: '#d97706' },
  essai:    { label: 'Essai',    bg: '#eff6ff', color: '#3b82f6' },
  annule:   { label: 'Annulé',   bg: '#f1f5f9', color: '#94a3b8' },
  inactif:  { label: 'Inactif',  bg: '#f1f5f9', color: '#94a3b8' },
}

const ROLE_COLORS: Record<string, { bg: string; color: string }> = {
  admin:      { bg: '#faf5ff', color: '#7c3aed' },
  manager:    { bg: '#eff6ff', color: '#3b82f6' },
  commercial: { bg: '#f0fdfa', color: '#0d9488' },
  finance:    { bg: '#fefce8', color: '#ca8a04' },
  stock:      { bg: '#fff7ed', color: '#ea580c' },
  readonly:   { bg: '#f1f5f9', color: '#475569' },
}

type Tab = 'info' | 'membres' | 'abonnement'

export default function AdminCompanyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const companyId = Number(id)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { platformRole } = useAdminAuthStore()
  const isSuperadmin = platformRole === 'superadmin'

  const [tab, setTab] = useState<Tab>('info')
  const [confirmAction, setConfirmAction] = useState<'suspend' | 'reactivate' | null>(null)

  // Abonnement actions
  type SubModal = 'changePlan' | 'renew' | 'extendTrial' | null
  const [subModal, setSubModal] = useState<SubModal>(null)
  const [selPlanId, setSelPlanId] = useState('')
  const [selCycle, setSelCycle] = useState<'mensuel' | 'annuel'>('mensuel')
  const [renewNote, setRenewNote] = useState('')
  const [trialDays, setTrialDays] = useState('14')
  const [subErr, setSubErr] = useState('')

  const { data: detail, isLoading } = useQuery({
    queryKey: ['admin-company', companyId],
    queryFn: () => backofficeApi.getCompany(companyId).then(r => r.data),
    enabled: !isNaN(companyId),
  })
  const company = detail?.company
  const abonnement = detail?.abonnement
  const usage = detail?.usage

  const { data: members, isLoading: membersLoading } = useQuery({
    queryKey: ['admin-company-members', companyId],
    queryFn: () => backofficeApi.getCompanyMembers(companyId).then(r => r.data),
    enabled: tab === 'membres' && !isNaN(companyId),
  })

  const { data: history, isLoading: historyLoading } = useQuery({
    queryKey: ['admin-company-history', companyId],
    queryFn: () => backofficeApi.getSubscriptionHistory(companyId).then(r => r.data),
    enabled: tab === 'abonnement' && !isNaN(companyId),
  })

  const suspendMut = useMutation({
    mutationFn: () => backofficeApi.suspendCompany(companyId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-company', companyId] }); qc.invalidateQueries({ queryKey: ['admin-companies'] }); setConfirmAction(null) },
  })
  const reactivateMut = useMutation({
    mutationFn: () => backofficeApi.reactivateCompany(companyId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-company', companyId] }); qc.invalidateQueries({ queryKey: ['admin-companies'] }); setConfirmAction(null) },
  })

  const { data: plans = [] } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: () => backofficeApi.listPlans(),
    enabled: tab === 'abonnement',
  })

  const changePlanMut = useMutation({
    mutationFn: () => backofficeApi.changePlan(companyId, Number(selPlanId), selCycle),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-company', companyId] }); qc.invalidateQueries({ queryKey: ['admin-company-history', companyId] }); setSubModal(null); setSubErr('') },
    onError: (e: unknown) => { const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error; setSubErr(msg || 'Erreur') },
  })
  const renewMut = useMutation({
    mutationFn: () => backofficeApi.renewSubscription(companyId, selCycle, renewNote || undefined),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-company', companyId] }); qc.invalidateQueries({ queryKey: ['admin-company-history', companyId] }); setSubModal(null); setSubErr(''); setRenewNote('') },
    onError: (e: unknown) => { const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error; setSubErr(msg || 'Erreur') },
  })
  const extendMut = useMutation({
    mutationFn: () => backofficeApi.extendTrial(companyId, Number(trialDays)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-company', companyId] }); qc.invalidateQueries({ queryKey: ['admin-company-history', companyId] }); setSubModal(null); setSubErr('') },
    onError: (e: unknown) => { const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error; setSubErr(msg || 'Erreur') },
  })

  function openSubModal(m: 'changePlan' | 'renew' | 'extendTrial') {
    setSubErr(''); setSelCycle('mensuel'); setRenewNote(''); setTrialDays('14')
    if (m === 'changePlan') setSelPlanId(String(abonnement?.plan?.id ?? ''))
    setSubModal(m)
  }

  function handleSubSubmit(e: FormEvent) {
    e.preventDefault()
    setSubErr('')
    if (subModal === 'changePlan') { if (!selPlanId) { setSubErr('Choisissez un plan.'); return } changePlanMut.mutate() }
    else if (subModal === 'renew') renewMut.mutate()
    else if (subModal === 'extendTrial') { if (!trialDays || Number(trialDays) <= 0) { setSubErr('Nombre de jours invalide.'); return } extendMut.mutate() }
  }

  const subSaving = changePlanMut.isPending || renewMut.isPending || extendMut.isPending

  const statut = abonnement?.statutEffectif ?? abonnement?.statut ?? 'inactif'
  const statutConfig = STATUT[statut] ?? STATUT.inactif
  const actLoading = suspendMut.isPending || reactivateMut.isPending

  const TABS: { id: Tab; label: string }[] = [
    { id: 'info', label: 'Informations' },
    { id: 'membres', label: `Membres${usage?.membres ? ` (${usage.membres})` : ''}` },
    { id: 'abonnement', label: 'Abonnement' },
  ]

  if (isLoading) return (
    <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
      {Array.from({length:3}).map((_,i) => <div key={i} style={{ borderRadius:12, border:`1px solid ${BORDER}`, padding:24, height:80, background:'linear-gradient(90deg,#f1f5f9 25%,#e9edf5 50%,#f1f5f9 75%)', backgroundSize:'200% 100%', animation:'sk 1.4s infinite' }} />)}
      <style>{`@keyframes sk{0%{background-position:200% 0}100%{background-position:-200% 0}}`}</style>
    </div>
  )

  if (!detail || !company) return (
    <div style={{ textAlign:'center', padding:'60px 0', color:'#94a3b8' }}>Entreprise introuvable.</div>
  )

  return (
    <>
      <style>{`
        .cdet-tab { padding:9px 16px; border:none; background:none; cursor:pointer; font-size:14px; font-weight:500; color:#64748b; border-bottom:2px solid transparent; transition:all .15s; }
        .cdet-tab.on { color:${ACCENT}; border-bottom-color:${ACCENT}; }
        .cdet-tab:hover:not(.on) { color:#1e293b; }
        .cdet-info-row { display:flex; padding:12px 0; border-bottom:1px solid ${BORDER}; }
        .cdet-info-row:last-child { border-bottom:none; }
        .cdet-sk { background:linear-gradient(90deg,#f1f5f9 25%,#e9edf5 50%,#f1f5f9 75%); background-size:200% 100%; animation:sk 1.4s infinite; border-radius:5px; }
        @keyframes sk { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
        .cdet-table { width:100%; border-collapse:collapse; }
        .cdet-table th { padding:9px 14px; text-align:left; font-size:11px; font-weight:600; color:#94a3b8; text-transform:uppercase; letter-spacing:.5px; border-bottom:1px solid ${BORDER}; background:#f8fafc; }
        .cdet-table td { padding:12px 14px; font-size:14px; color:#334155; border-bottom:1px solid ${BORDER}; }
        .cdet-table tr:last-child td { border-bottom:none; }
      `}</style>

      {/* Back + header */}
      <div style={{ marginBottom:20 }}>
        <button onClick={() => navigate('/companies')} style={{ display:'flex', alignItems:'center', gap:6, border:'none', background:'none', cursor:'pointer', color:'#64748b', fontSize:13, fontWeight:500, marginBottom:14, padding:0 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          Retour aux entreprises
        </button>

        <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', flexWrap:'wrap', gap:12 }}>
          <div style={{ display:'flex', alignItems:'center', gap:14 }}>
            <div style={{ width:52, height:52, borderRadius:12, background:`${ACCENT}18`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:20, fontWeight:700, color:ACCENT, flexShrink:0 }}>
              {company.nom.charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize:20, fontWeight:700, color:'#0f172a' }}>{company.nom}</div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginTop:4, flexWrap:'wrap' }}>
                <span style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'3px 10px', borderRadius:20, background:statutConfig.bg, color:statutConfig.color, fontSize:12, fontWeight:600 }}>
                  <span style={{ width:6, height:6, borderRadius:'50%', background:statutConfig.color }} />{statutConfig.label}
                </span>
                {abonnement?.plan?.nom && (
                  <span style={{ fontSize:12, color:'#64748b' }}>Plan {abonnement.plan.nom}</span>
                )}
              </div>
            </div>
          </div>

          {isSuperadmin && (
            <div style={{ display:'flex', gap:8 }}>
              {statut === 'suspendu'
                ? <button onClick={() => setConfirmAction('reactivate')} style={{ display:'flex', alignItems:'center', gap:6, padding:'8px 16px', borderRadius:8, border:'none', background:'#dcfce7', color:'#16a34a', fontSize:13, fontWeight:600, cursor:'pointer' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    Réactiver
                  </button>
                : <button onClick={() => setConfirmAction('suspend')} style={{ display:'flex', alignItems:'center', gap:6, padding:'8px 16px', borderRadius:8, border:'none', background:'#fee2e2', color:'#ef4444', fontSize:13, fontWeight:600, cursor:'pointer' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                    Suspendre
                  </button>
              }
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background:'#fff', borderRadius:12, border:`1px solid ${BORDER}`, overflow:'hidden' }}>
        <div style={{ display:'flex', borderBottom:`1px solid ${BORDER}`, padding:'0 6px' }}>
          {TABS.map(t => (
            <button key={t.id} className={`cdet-tab${tab===t.id?' on':''}`} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>

        <div style={{ padding:'20px 22px' }}>
          {/* Info tab */}
          {tab === 'info' && (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(260px,1fr))', gap:24 }}>
              <div>
                <div style={{ fontWeight:600, fontSize:14, color:'#1e293b', marginBottom:12 }}>Coordonnées</div>
                {[
                  { l:'Nom', v:company.nom },
                  { l:'Téléphone', v:company.telephone },
                  { l:'Email', v:company.email },
                  { l:'Adresse', v:company.adresse },
                ].map(r => (
                  <div key={r.l} className="cdet-info-row">
                    <span style={{ width:120, flexShrink:0, fontSize:13, color:'#94a3b8', fontWeight:500 }}>{r.l}</span>
                    <span style={{ fontSize:13, color:'#1e293b' }}>{r.v ?? '—'}</span>
                  </div>
                ))}
              </div>
              <div>
                <div style={{ fontWeight:600, fontSize:14, color:'#1e293b', marginBottom:12 }}>Identification légale</div>
                {[
                  { l:'NINEA', v:company.ninea },
                  { l:'RCCM', v:company.rccm },
                  { l:'ID', v:`#${company.id}` },
                  { l:'Inscription', v:fmtDate(company.createdAt) },
                ].map(r => (
                  <div key={r.l} className="cdet-info-row">
                    <span style={{ width:120, flexShrink:0, fontSize:13, color:'#94a3b8', fontWeight:500 }}>{r.l}</span>
                    <span style={{ fontSize:13, color:'#1e293b' }}>{r.v ?? '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Membres tab */}
          {tab === 'membres' && (
            membersLoading ? (
              <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                {Array.from({length:4}).map((_,i) => <div key={i} className="cdet-sk" style={{ height:48 }} />)}
              </div>
            ) : (
              <div style={{ overflowX:'auto', scrollbarWidth:'none' }}>
                <table className="cdet-table" style={{ minWidth:480 }}>
                  <thead><tr><th>Membre</th><th>Rôle</th><th>Téléphone</th></tr></thead>
                  <tbody>
                    {!members || members.length === 0
                      ? <tr><td colSpan={3} style={{ textAlign:'center', color:'#94a3b8', padding:'32px 0' }}>Aucun membre</td></tr>
                      : (members as AdminMember[]).map(m => {
                        const rc = ROLE_COLORS[m.companyRole] ?? { bg:'#f1f5f9', color:'#475569' }
                        return (
                          <tr key={m.id}>
                            <td>
                              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                                <div style={{ width:30, height:30, borderRadius:'50%', background:`${ACCENT}18`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:700, color:ACCENT, flexShrink:0 }}>
                                  {m.prenom?.charAt(0)}{m.nom?.charAt(0)}
                                </div>
                                <div>
                                  <div style={{ fontWeight:600, fontSize:13, color:'#1e293b' }}>{m.prenom} {m.nom}</div>
                                  {m.email && <div style={{ fontSize:11, color:'#94a3b8' }}>{m.email}</div>}
                                </div>
                              </div>
                            </td>
                            <td>
                              <span style={{ padding:'2px 10px', borderRadius:20, background:rc.bg, color:rc.color, fontSize:11, fontWeight:600, textTransform:'capitalize' }}>{m.companyRole}</span>
                            </td>
                            <td style={{ fontSize:13, color:'#64748b' }}>{m.telephone ?? '—'}</td>
                          </tr>
                        )
                      })
                    }
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* Abonnement tab */}
          {tab === 'abonnement' && (
            <>
              {/* Actions superadmin */}
              {isSuperadmin && (
                <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:16 }}>
                  <button onClick={() => openSubModal('changePlan')} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:7, border:'none', background:'#eff6ff', color:'#3b82f6', fontSize:13, fontWeight:600, cursor:'pointer' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
                    Changer le plan
                  </button>
                  <button onClick={() => openSubModal('renew')} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:7, border:'none', background:'#f0fdf4', color:'#16a34a', fontSize:13, fontWeight:600, cursor:'pointer' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                    Renouveler
                  </button>
                  <button onClick={() => openSubModal('extendTrial')} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:7, border:'none', background:'#fefce8', color:'#ca8a04', fontSize:13, fontWeight:600, cursor:'pointer' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    Prolonger l'essai
                  </button>
                </div>
              )}

              {/* Abonnement actuel */}
              {abonnement && (
                <div style={{ background:'#f8fafc', border:`1px solid ${BORDER}`, borderRadius:10, padding:'16px 18px', marginBottom:20 }}>
                  <div style={{ fontWeight:600, fontSize:14, color:'#1e293b', marginBottom:12 }}>Abonnement actuel</div>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))', gap:12 }}>
                    {[
                      { l:'Plan', v: abonnement.plan?.nom ?? '—' },
                      { l:'Statut', v: (STATUT[abonnement.statutEffectif ?? abonnement.statut ?? 'inactif'] ?? STATUT.inactif).label },
                      { l:'Cycle', v: abonnement.cycle ?? '—' },
                      { l:'Fin période', v: fmtDate(abonnement.dateFinPeriode) },
                      { l:'Fin essai', v: fmtDate(abonnement.dateFinEssai) },
                      { l:'Membres', v: usage?.membres ?? '—' },
                    ].map(r => (
                      <div key={r.l}>
                        <div style={{ fontSize:11, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', letterSpacing:'.5px', marginBottom:4 }}>{r.l}</div>
                        <div style={{ fontSize:14, color:'#1e293b', fontWeight:500 }}>{r.v}</div>
                      </div>
                    ))}
                  </div>
                  {usage && (
                    <div style={{ marginTop:16, paddingTop:14, borderTop:`1px solid ${BORDER}` }}>
                      <div style={{ fontSize:11, color:'#94a3b8', fontWeight:600, textTransform:'uppercase', letterSpacing:'.5px', marginBottom:10 }}>Usage données</div>
                      <div style={{ display:'flex', flexWrap:'wrap', gap:'6px 16px' }}>
                        {[['Clients', usage.clients],['Produits', usage.produits],['Devis', usage.devis],['Commandes', usage.commandes],['Factures', usage.factures],['Fournisseurs', usage.fournisseurs]].map(([l,v]) => (
                          <span key={l} style={{ fontSize:13, color:'#475569' }}><strong style={{ color:'#0f172a' }}>{v}</strong> {l}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Historique événements */}
              {historyLoading ? (
                <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                  {Array.from({length:3}).map((_,i) => <div key={i} className="cdet-sk" style={{ height:48 }} />)}
                </div>
              ) : !history || (history as SubscriptionHistoryEntry[]).length === 0 ? (
                <div style={{ textAlign:'center', color:'#94a3b8', padding:'24px 0' }}>Aucun événement d'abonnement</div>
              ) : (
                <>
                  <div style={{ fontWeight:600, fontSize:14, color:'#1e293b', marginBottom:10 }}>Historique des événements</div>
                  <div style={{ overflowX:'auto', scrollbarWidth:'none' }}>
                    <table className="cdet-table" style={{ minWidth:420 }}>
                      <thead><tr><th>Type</th><th>Statut résultant</th><th>Note</th><th>Date</th></tr></thead>
                      <tbody>
                        {(history as SubscriptionHistoryEntry[]).map(h => {
                          const hs = STATUT[h.statut ?? 'inactif'] ?? STATUT.inactif
                          return (
                            <tr key={h.id}>
                              <td style={{ fontWeight:600, color:'#1e293b', fontFamily:'monospace', fontSize:12 }}>{h.type}</td>
                              <td>{h.statut ? <span style={{ padding:'2px 9px', borderRadius:20, background:hs.bg, color:hs.color, fontSize:12, fontWeight:600 }}>{hs.label}</span> : '—'}</td>
                              <td style={{ fontSize:13, color:'#64748b' }}>{h.note ?? '—'}</td>
                              <td style={{ fontSize:12, color:'#94a3b8', whiteSpace:'nowrap' }}>{fmtDate(h.createdAt)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Subscription action modal */}
      {subModal && (
        <div style={{ position:'fixed', inset:0, zIndex:100, background:'rgba(0,0,0,.45)', backdropFilter:'blur(4px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={() => !subSaving && setSubModal(null)}>
          <div onClick={e => e.stopPropagation()} style={{ background:'#fff', borderRadius:14, padding:'28px', width:'100%', maxWidth:420, boxShadow:'0 20px 60px rgba(0,0,0,.15)' }}>
            <div style={{ fontWeight:700, fontSize:17, color:'#0f172a', marginBottom:18 }}>
              {subModal === 'changePlan' && 'Changer le plan'}
              {subModal === 'renew' && 'Renouveler l\'abonnement'}
              {subModal === 'extendTrial' && 'Prolonger la période d\'essai'}
            </div>
            <form onSubmit={handleSubSubmit} style={{ display:'flex', flexDirection:'column', gap:14 }}>
              {subModal === 'changePlan' && (
                <>
                  <div>
                    <label style={{ display:'block', fontSize:13, fontWeight:500, color:'#475569', marginBottom:6 }}>Nouveau plan</label>
                    <select value={selPlanId} onChange={e => setSelPlanId(e.target.value)}
                      style={{ width:'100%', padding:'9px 12px', border:`1.5px solid ${BORDER}`, borderRadius:8, fontSize:14, color:'#1e293b', background:'#fff' }}>
                      <option value="">— Choisir —</option>
                      {plans.map(p => <option key={p.id} value={String(p.id)}>{p.nom} ({p.code})</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ display:'block', fontSize:13, fontWeight:500, color:'#475569', marginBottom:6 }}>Cycle de facturation</label>
                    <select value={selCycle} onChange={e => setSelCycle(e.target.value as 'mensuel' | 'annuel')}
                      style={{ width:'100%', padding:'9px 12px', border:`1.5px solid ${BORDER}`, borderRadius:8, fontSize:14, color:'#1e293b', background:'#fff' }}>
                      <option value="mensuel">Mensuel</option>
                      <option value="annuel">Annuel</option>
                    </select>
                  </div>
                </>
              )}
              {subModal === 'renew' && (
                <>
                  <div>
                    <label style={{ display:'block', fontSize:13, fontWeight:500, color:'#475569', marginBottom:6 }}>Cycle</label>
                    <select value={selCycle} onChange={e => setSelCycle(e.target.value as 'mensuel' | 'annuel')}
                      style={{ width:'100%', padding:'9px 12px', border:`1.5px solid ${BORDER}`, borderRadius:8, fontSize:14, color:'#1e293b', background:'#fff' }}>
                      <option value="mensuel">Mensuel (+30 jours)</option>
                      <option value="annuel">Annuel (+365 jours)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display:'block', fontSize:13, fontWeight:500, color:'#475569', marginBottom:6 }}>Note (optionnel)</label>
                    <input value={renewNote} onChange={e => setRenewNote(e.target.value)} placeholder="ex: paiement reçu le 09/12/2026"
                      style={{ width:'100%', padding:'9px 12px', border:`1.5px solid ${BORDER}`, borderRadius:8, fontSize:14, color:'#1e293b', background:'#f8fafc', boxSizing:'border-box' }} />
                  </div>
                </>
              )}
              {subModal === 'extendTrial' && (
                <div>
                  <label style={{ display:'block', fontSize:13, fontWeight:500, color:'#475569', marginBottom:6 }}>Nombre de jours supplémentaires (1–90)</label>
                  <input type="number" min={1} max={90} value={trialDays} onChange={e => setTrialDays(e.target.value)}
                    style={{ width:'50%', padding:'9px 12px', border:`1.5px solid ${BORDER}`, borderRadius:8, fontSize:14, color:'#1e293b', background:'#f8fafc', boxSizing:'border-box' }} />
                </div>
              )}
              {subErr && <div style={{ color:'#ef4444', fontSize:13 }}>{subErr}</div>}
              <div style={{ display:'flex', gap:10, justifyContent:'flex-end', marginTop:4 }}>
                <button type="button" onClick={() => setSubModal(null)} disabled={subSaving}
                  style={{ padding:'9px 18px', borderRadius:8, border:`1.5px solid ${BORDER}`, background:'#fff', fontSize:14, fontWeight:500, color:'#475569', cursor:'pointer' }}>Annuler</button>
                <button type="submit" disabled={subSaving}
                  style={{ padding:'9px 18px', borderRadius:8, border:'none', background:ACCENT, color:'#fff', fontSize:14, fontWeight:600, cursor:'pointer', opacity:subSaving?0.7:1 }}>
                  {subSaving ? 'En cours…' : 'Confirmer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm modal */}
      {confirmAction && (
        <div style={{ position:'fixed', inset:0, zIndex:100, background:'rgba(0,0,0,.45)', backdropFilter:'blur(4px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={() => !actLoading && setConfirmAction(null)}>
          <div onClick={e => e.stopPropagation()} style={{ background:'#fff', borderRadius:14, padding:'28px 28px 24px', width:'100%', maxWidth:400, boxShadow:'0 20px 60px rgba(0,0,0,.15)' }}>
            <div style={{ fontWeight:700, fontSize:17, color:'#0f172a', marginBottom:8 }}>
              {confirmAction==='suspend' ? "Suspendre l'entreprise" : "Réactiver l'entreprise"}
            </div>
            <div style={{ fontSize:14, color:'#475569', lineHeight:1.5, marginBottom:24 }}>
              {confirmAction==='suspend'
                ? <>Voulez-vous suspendre <strong>{company.nom}</strong> ? Tous les membres perdront l'accès.</>
                : <>Voulez-vous réactiver <strong>{company.nom}</strong> ?</>
              }
            </div>
            <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
              <button onClick={() => setConfirmAction(null)} disabled={actLoading} style={{ padding:'9px 18px', borderRadius:8, border:`1.5px solid ${BORDER}`, background:'#fff', fontSize:14, fontWeight:500, color:'#475569', cursor:'pointer' }}>Annuler</button>
              <button onClick={() => confirmAction==='suspend' ? suspendMut.mutate() : reactivateMut.mutate()} disabled={actLoading}
                style={{ padding:'9px 18px', borderRadius:8, border:'none', fontSize:14, fontWeight:600, cursor:'pointer', background:confirmAction==='suspend'?'#ef4444':'#16a34a', color:'#fff', opacity:actLoading?.7:1 }}>
                {actLoading ? 'En cours…' : confirmAction==='suspend' ? 'Suspendre' : 'Réactiver'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
