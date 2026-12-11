import { useState, useRef, useEffect } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
import { supportApi, type SupportTicket } from '@/lib/api'
import { EnvelopeSimple, WhatsappLogo, Globe, Clock, ArrowLeft, Plus, ChatCircle, ArrowRight } from '@phosphor-icons/react'

// ── constants ─────────────────────────────────────────────────────────────────

const CATEGORIES = [
  { value: 'question',    label: 'Question générale' },
  { value: 'incident',    label: 'Incident / Bug' },
  { value: 'facturation', label: 'Facturation' },
  { value: 'integration', label: 'Intégration' },
  { value: 'autre',       label: 'Autre' },
]

const PRIORITES = [
  { value: 'basse',    label: 'Basse' },
  { value: 'normale',  label: 'Normale' },
  { value: 'haute',    label: 'Haute' },
  { value: 'critique', label: 'Critique' },
]

const STATUT_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  ouvert:             { label: 'Ouvert',             bg: '#eff6ff', color: '#2563eb' },
  en_cours:           { label: 'En cours',           bg: '#fefce8', color: '#a16207' },
  en_attente_client:  { label: 'En attente de vous', bg: '#fff7ed', color: '#c2410c' },
  resolu:             { label: 'Résolu',             bg: '#dcfce7', color: '#16a34a' },
  ferme:              { label: 'Fermé',              bg: '#f1f5f9', color: '#475569' },
}

const PRIORITE_BADGE: Record<string, { dot: string }> = {
  basse:    { dot: '#94a3b8' },
  normale:  { dot: '#6366f1' },
  haute:    { dot: '#f59e0b' },
  critique: { dot: '#ef4444' },
}

const FAQ = [
  { q: 'Comment ajouter un membre à mon équipe ?', a: 'Allez dans Paramètres → Équipe, puis cliquez sur "Inviter un membre". Chaque membre reçoit un rôle défini (manager, commercial, finance, stock ou lecture seule).' },
  { q: 'Comment générer un PDF de devis ou de facture ?', a: 'Dans la liste des devis (ou factures), cliquez sur la ligne concernée pour ouvrir le détail, puis utilisez le bouton "Télécharger PDF".' },
  { q: "Qu'est-ce que le Score de Santé Financière ?", a: "C'est un indicateur composite (0–100) calculé à partir de vos données : rentabilité, liquidité, créances, performance du CA, niveau de stock et dettes fournisseurs. Disponible sur les plans Pro et Business." },
  { q: 'Comment passer au plan Pro ou Business ?', a: 'Dans Paramètres → Abonnement, comparez les plans et contactez notre équipe. Nous activons votre plan directement, sans interruption de service.' },
  { q: 'Mes données sont-elles sécurisées ?', a: "Oui. Chaque entreprise est isolée (architecture multi-tenant) ; vos données ne sont jamais visibles par d'autres clients. Les accès sont protégés par JWT et optionnellement par la vérification 2FA par email." },
  { q: 'Comment réinitialiser mon mot de passe ?', a: "Sur la page de connexion, cliquez sur « Mot de passe oublié ? ». Saisissez votre email et vous recevrez un lien de réinitialisation valable 1 heure." },
]

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}
function fmtDateTime(d: string) {
  return new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// ── component ─────────────────────────────────────────────────────────────────

type View = 'home' | 'new' | 'list' | 'detail'

export default function SupportPage() {
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [view, setView] = useState<View>('home')
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null)

  // new ticket form
  const [sujet, setSujet] = useState('')
  const [message, setMessage] = useState('')
  const [categorie, setCategorie] = useState('question')
  const [priorite, setPriorite] = useState('normale')
  const [formErr, setFormErr] = useState('')

  // reply
  const [replyText, setReplyText] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const backHref = token ? '/dashboard' : '/'

  // queries
  const ticketsQ = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => supportApi.listMyTickets().then(r => r.data),
    enabled: !!token && (view === 'list' || view === 'home'),
  })

  const detailQ = useQuery({
    queryKey: ['my-ticket', selectedTicket?.id],
    queryFn: () => supportApi.getMyTicket(selectedTicket!.id).then(r => r.data),
    enabled: !!selectedTicket && view === 'detail',
    refetchInterval: 15_000,
  })

  const createMut = useMutation({
    mutationFn: () => supportApi.createTicket({ sujet, message, categorie, priorite }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-tickets'] })
      setSujet(''); setMessage(''); setCategorie('question'); setPriorite('normale'); setFormErr('')
      setView('list')
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setFormErr(msg || 'Une erreur est survenue.')
    },
  })

  const replyMut = useMutation({
    mutationFn: (text: string) => supportApi.replyMyTicket(selectedTicket!.id, text),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-ticket', selectedTicket?.id] })
      qc.invalidateQueries({ queryKey: ['my-tickets'] })
      setReplyText('')
    },
  })

  useEffect(() => {
    if (view === 'detail') messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [detailQ.data?.messages?.length, view])

  function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!sujet.trim() || !message.trim()) { setFormErr('Sujet et message sont obligatoires.'); return }
    setFormErr('')
    createMut.mutate()
  }

  function openDetail(t: SupportTicket) {
    setSelectedTicket(t)
    setView('detail')
  }

  const P = 'var(--color-primary, #6366f1)'

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', fontFamily: 'var(--font-sans, system-ui, sans-serif)' }}>
      <style>{`
        .sp-card { background:#fff; border:1px solid #e9edf5; border-radius:16px; padding:24px; box-shadow:0 1px 3px rgba(0,0,0,.04); }
        .sp-btn-primary { display:inline-flex; align-items:center; gap:7px; padding:10px 20px; border-radius:10px; border:none; background:${P}; color:#fff; font-size:13px; font-weight:700; cursor:pointer; transition:opacity .15s; }
        .sp-btn-primary:hover { opacity:.88; }
        .sp-btn-primary:disabled { opacity:.5; cursor:not-allowed; }
        .sp-btn-ghost { display:inline-flex; align-items:center; gap:6px; padding:9px 16px; border-radius:10px; border:1.5px solid #e9edf5; background:#fff; color:#475569; font-size:13px; font-weight:600; cursor:pointer; transition:border-color .15s; }
        .sp-btn-ghost:hover { border-color:#94a3b8; }
        .sp-input { width:100%; padding:10px 13px; border-radius:9px; border:1.5px solid #e9edf5; font-size:14px; color:#1e293b; background:#fafafa; outline:none; box-sizing:border-box; transition:border-color .15s; }
        .sp-input:focus { border-color:${P}; background:#fff; }
        .sp-select { width:100%; padding:10px 13px; border-radius:9px; border:1.5px solid #e9edf5; font-size:14px; color:#1e293b; background:#fff; outline:none; cursor:pointer; }
        .sp-label { display:block; font-size:12px; font-weight:600; color:#475569; margin-bottom:6px; }
        .sp-ticket-row { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:14px 16px; border-radius:12px; border:1px solid #e9edf5; background:#fff; cursor:pointer; transition:border-color .15s, box-shadow .15s; }
        .sp-ticket-row:hover { border-color:${P}; box-shadow:0 2px 8px rgba(99,102,241,.08); }
        .sp-contact:hover { border-color:${P} !important; transform:translateY(-1px); }
        .sp-faq-btn:hover { background:#f8fafc; }
        .sp-bubble { max-width:78%; padding:10px 14px; border-radius:14px; font-size:13px; line-height:1.55; word-break:break-word; }
      `}</style>

      {/* Header */}
      <header style={{ background: '#fff', borderBottom: '1px solid #e9edf5', padding: '0 clamp(16px,4vw,48px)', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, zIndex: 30 }}>
        <img src="/logo.png" alt="Naatalix" style={{ height: 34, width: 'auto' }} />
        <button onClick={() => navigate(backHref)}
          style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: P, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
          <ArrowLeft size={14} weight="bold" />
          {token ? 'Retour au dashboard' : "Retour à l'accueil"}
        </button>
      </header>

      {/* Hero */}
      <div style={{ background: `linear-gradient(135deg, ${P} 0%, #818cf8 100%)`, padding: 'clamp(28px,4vw,48px) clamp(16px,4vw,48px)', textAlign: 'center' }}>
        <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,.7)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Centre de support</p>
        <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(22px,3vw,32px)', fontWeight: 800, color: '#fff', letterSpacing: '-0.5px' }}>Comment pouvons-nous vous aider ?</h1>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: 'rgba(255,255,255,.8)' }}>Notre équipe répond sous 24 h (jours ouvrables)</p>
        {token && (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="sp-btn-primary" style={{ background: '#fff', color: P }} onClick={() => setView('new')}>
              <Plus size={15} weight="bold" /> Nouveau ticket
            </button>
            <button className="sp-btn-ghost" style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} onClick={() => setView('list')}>
              <ChatCircle size={15} /> Mes tickets
              {ticketsQ.data && ticketsQ.data.filter(t => t.statut === 'en_attente_client').length > 0 && (
                <span style={{ padding: '1px 7px', borderRadius: 10, background: '#ef4444', color: '#fff', fontSize: 11, fontWeight: 700 }}>
                  {ticketsQ.data.filter(t => t.statut === 'en_attente_client').length}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      <main style={{ maxWidth: 820, margin: '0 auto', padding: 'clamp(20px,3vw,40px) clamp(16px,4vw,24px)', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* ── Nouveau ticket ───────────────────────────────────── */}
        {view === 'new' && (
          <div className="sp-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
              <button onClick={() => setView('home')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', padding: 2 }}>
                <ArrowLeft size={18} />
              </button>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>Nouveau ticket</div>
            </div>

            {formErr && (
              <div style={{ padding: '10px 14px', borderRadius: 9, background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: 13, marginBottom: 16 }}>
                {formErr}
              </div>
            )}

            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label className="sp-label">Sujet *</label>
                <input className="sp-input" placeholder="Décrivez brièvement votre problème" value={sujet} onChange={e => setSujet(e.target.value)} required maxLength={120} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="sp-label">Catégorie</label>
                  <select className="sp-select" value={categorie} onChange={e => setCategorie(e.target.value)}>
                    {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="sp-label">Priorité</label>
                  <select className="sp-select" value={priorite} onChange={e => setPriorite(e.target.value)}>
                    {PRIORITES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="sp-label">Message *</label>
                <textarea className="sp-input" rows={5} placeholder="Décrivez votre problème en détail. Plus vous êtes précis, plus nous pourrons vous aider rapidement." value={message} onChange={e => setMessage(e.target.value)} required style={{ resize: 'vertical', fontFamily: 'inherit' }} />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="sp-btn-ghost" onClick={() => setView('home')}>Annuler</button>
                <button type="submit" className="sp-btn-primary" disabled={createMut.isPending}>
                  {createMut.isPending ? 'Envoi…' : 'Envoyer le ticket'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── Liste de mes tickets ─────────────────────────────── */}
        {view === 'list' && (
          <div className="sp-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={() => setView('home')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', padding: 2 }}>
                  <ArrowLeft size={18} />
                </button>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>Mes tickets</div>
              </div>
              <button className="sp-btn-primary" onClick={() => setView('new')}>
                <Plus size={14} weight="bold" /> Nouveau ticket
              </button>
            </div>

            {ticketsQ.isLoading ? (
              <div style={{ color: '#94a3b8', fontSize: 13, textAlign: 'center', padding: '32px 0' }}>Chargement…</div>
            ) : !ticketsQ.data?.length ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                <ChatCircle size={40} style={{ marginBottom: 10, opacity: .4 }} />
                <div style={{ fontSize: 14 }}>Aucun ticket pour l'instant</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>Créez un ticket si vous avez besoin d'aide.</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {ticketsQ.data.map(t => {
                  const sb = STATUT_BADGE[t.statut] ?? STATUT_BADGE.ouvert
                  const pb = PRIORITE_BADGE[t.priorite] ?? PRIORITE_BADGE.normale
                  return (
                    <div key={t.id} className="sp-ticket-row" onClick={() => openDetail(t)}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <div style={{ width: 7, height: 7, borderRadius: '50%', background: pb.dot, flexShrink: 0 }} />
                          <span style={{ fontWeight: 600, fontSize: 13, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.sujet}</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>
                          #{t.id} · {CATEGORIES.find(c => c.value === t.categorie)?.label ?? t.categorie} · {fmtDate(t.updatedAt)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span style={{ padding: '2px 10px', borderRadius: 20, background: sb.bg, color: sb.color, fontSize: 11, fontWeight: 600 }}>{sb.label}</span>
                        <ArrowRight size={14} color="#94a3b8" />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Détail d'un ticket ───────────────────────────────── */}
        {view === 'detail' && selectedTicket && (
          <div className="sp-card">
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 18 }}>
              <button onClick={() => setView('list')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', padding: 2, marginTop: 2, flexShrink: 0 }}>
                <ArrowLeft size={18} />
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>{selectedTicket.sujet}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {(() => {
                    const sb = STATUT_BADGE[detailQ.data?.statut ?? selectedTicket.statut] ?? STATUT_BADGE.ouvert
                    return <span style={{ padding: '2px 10px', borderRadius: 20, background: sb.bg, color: sb.color, fontSize: 11, fontWeight: 600 }}>{sb.label}</span>
                  })()}
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>#{selectedTicket.id} · {CATEGORIES.find(c => c.value === selectedTicket.categorie)?.label}</span>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 120, maxHeight: 420, overflowY: 'auto', padding: '4px 0', marginBottom: 16 }}>
              {detailQ.isLoading ? (
                <div style={{ color: '#94a3b8', fontSize: 13, textAlign: 'center', padding: '24px 0' }}>Chargement…</div>
              ) : !detailQ.data?.messages?.length ? (
                <div style={{ color: '#94a3b8', fontSize: 13, textAlign: 'center', padding: '24px 0' }}>Aucun message</div>
              ) : (
                detailQ.data.messages.map((m) => {
                  const isStaff = m.authorType === 'staff'
                  return (
                    <div key={m.id} style={{ display: 'flex', justifyContent: isStaff ? 'flex-start' : 'flex-end' }}>
                      <div>
                        <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 3, textAlign: isStaff ? 'left' : 'right' }}>
                          {isStaff ? 'Support Naatalix' : (user ? `${user.prenom} ${user.nom}` : 'Vous')} · {fmtDateTime(m.createdAt)}
                        </div>
                        <div className="sp-bubble" style={{
                          background: isStaff ? '#f1f5f9' : P,
                          color: isStaff ? '#1e293b' : '#fff',
                          borderRadius: isStaff ? '4px 14px 14px 14px' : '14px 4px 14px 14px',
                        }}>
                          {m.message}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Reply */}
            {detailQ.data?.statut !== 'ferme' ? (
              <form onSubmit={e => { e.preventDefault(); if (replyText.trim()) replyMut.mutate(replyText) }}
                style={{ display: 'flex', gap: 8 }}>
                <input className="sp-input" style={{ flex: 1 }} placeholder="Écrire un message…" value={replyText}
                  onChange={e => setReplyText(e.target.value)} disabled={replyMut.isPending} />
                <button type="submit" className="sp-btn-primary" disabled={!replyText.trim() || replyMut.isPending}
                  style={{ padding: '10px 16px', flexShrink: 0 }}>
                  {replyMut.isPending ? '…' : 'Envoyer'}
                </button>
              </form>
            ) : (
              <div style={{ textAlign: 'center', fontSize: 12, color: '#94a3b8', padding: '10px 0', borderTop: '1px solid #f1f5f9' }}>
                Ce ticket est fermé. Créez un nouveau ticket si besoin.
              </div>
            )}
          </div>
        )}

        {/* ── Home : contacts + FAQ ────────────────────────────── */}
        {view === 'home' && (
          <>
            {/* Contacts */}
            <div className="sp-card">
              <p style={{ margin: '0 0 14px', fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Nous contacter</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
                {[
                  { Icon: EnvelopeSimple, label: 'Email', value: 'contact@ataabaexpertise.com', href: `mailto:contact@ataabaexpertise.com?subject=Support Naatalix${user ? ` — ${user.nom}` : ''}`, bg: '#ede9fe', color: '#6d28d9' },
                  { Icon: WhatsappLogo,   label: 'WhatsApp', value: '+221 78 751 72 72', href: 'https://wa.me/221787517272', bg: '#dcfce7', color: '#15803d' },
                  { Icon: Globe,         label: 'Site web', value: 'ataabaexpertise.org', href: 'https://ataabaexpertise.org', bg: '#dbeafe', color: '#1d4ed8' },
                ].map(({ Icon, label, value, href, bg, color }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="sp-contact"
                    style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16, borderRadius: 14, border: '1px solid #e9edf5', background: '#fafafa', textDecoration: 'none', transition: 'border-color 0.15s, transform 0.15s' }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon size={18} color={color} weight="fill" />
                    </div>
                    <div>
                      <p style={{ margin: '0 0 2px', fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>{label}</p>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#1e293b' }}>{value}</p>
                    </div>
                  </a>
                ))}
              </div>
            </div>

            {/* Horaires */}
            <div className="sp-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Clock size={15} color="#94a3b8" />
                <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Horaires de support</p>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px,1fr))', gap: 10 }}>
                {[{ jour: 'Lun – Ven', heure: '08 h 00 – 18 h 00' }, { jour: 'Samedi', heure: '09 h 00 – 13 h 00' }, { jour: 'Dimanche', heure: 'Fermé' }]
                  .map(({ jour, heure }) => (
                    <div key={jour} style={{ padding: '12px 16px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e9edf5' }}>
                      <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 600, color: '#94a3b8' }}>{jour}</p>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: heure === 'Fermé' ? '#94a3b8' : '#1e293b' }}>{heure}</p>
                    </div>
                  ))}
              </div>
            </div>

            {/* FAQ */}
            <div className="sp-card">
              <p style={{ margin: '0 0 14px', fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Questions fréquentes</p>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {FAQ.map(({ q, a }, idx) => (
                  <div key={idx} style={{ borderTop: idx === 0 ? 'none' : '1px solid #f1f5f9' }}>
                    <button type="button" className="sp-faq-btn"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      style={{ width: '100%', textAlign: 'left', padding: '13px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: 'none', border: 'none', cursor: 'pointer', borderRadius: 8, transition: 'background .12s' }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{q}</span>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                        style={{ transform: openFaq === idx ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}>
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                    {openFaq === idx && (
                      <div style={{ paddingBottom: 14, paddingRight: 24, fontSize: 13, color: '#64748b', lineHeight: 1.6 }}>{a}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Lien aide */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderRadius: 14, border: '1px solid #e9edf5', background: '#fff' }}>
              <div>
                <p style={{ margin: '0 0 3px', fontSize: 13, fontWeight: 700, color: '#1e293b' }}>Centre d'aide complet</p>
                <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>Guides détaillés, tutoriels et FAQ par catégorie</p>
              </div>
              <Link to="/help" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 10, background: P, color: '#fff', textDecoration: 'none', fontSize: 12, fontWeight: 700 }}>
                Voir l'aide →
              </Link>
            </div>

            {/* Footer */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingTop: 16, borderTop: '1px solid #e9edf5', fontSize: 11, color: '#94a3b8' }}>
              <span>© 2026 ATAABA. Tous droits réservés.</span>
              <div style={{ display: 'flex', gap: 16 }}>
                {[{ to: '/privacy', label: 'Confidentialité' }, { to: '/terms', label: 'CGU' }, { to: '/help', label: 'Aide' }].map(({ to, label }) => (
                  <Link key={to} to={to} style={{ color: '#94a3b8', textDecoration: 'none' }}
                    onMouseEnter={e => ((e.target as HTMLAnchorElement).style.color = '#1e293b')}
                    onMouseLeave={e => ((e.target as HTMLAnchorElement).style.color = '#94a3b8')}>
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
