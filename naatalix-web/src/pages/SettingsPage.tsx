import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { companyApi, sitesApi } from '@/lib/api'
import type { Company, CompanyUser, Site, CreateMemberPayload } from '@/lib/api'
import { usePermissions } from '@/hooks/usePermissions'
import { useAuthStore } from '@/store/authStore'
import { useThemeStore, THEMES } from '@/store/themeStore'
import {
  Buildings, Users, MapPin, ShieldCheck, CreditCard, ClockCounterClockwise,
  PencilSimple, Plus, ArrowRight, CheckCircle, Star, ArrowSquareOut, Trash,
  Eye, EyeSlash, Check, Palette, Lock,
} from '@phosphor-icons/react'
import { authApi } from '@/lib/api'

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—'

const fmtFCFA = (n: number) =>
  n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FCFA'

// ── Rôles ────────────────────────────────────────────────────────────────────
const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin', manager: 'Manager', commercial: 'Commercial',
  finance: 'Finance', stock: 'Stock', readonly: 'Lecture seule',
}
const ROLE_BADGE: Record<string, { bg: string; color: string }> = {
  admin:      { bg: '#ede9fe', color: '#6d28d9' },
  manager:    { bg: '#fef9c3', color: '#b45309' },
  commercial: { bg: '#dcfce7', color: '#15803d' },
  finance:    { bg: '#dbeafe', color: '#1d4ed8' },
  stock:      { bg: '#f1f5f9', color: '#475569' },
  readonly:   { bg: '#f1f5f9', color: '#94a3b8' },
}
const COMPANY_ROLES = ['admin', 'manager', 'commercial', 'finance', 'stock', 'readonly'] as const

// ── Plans ────────────────────────────────────────────────────────────────────
const PLANS = [
  {
    code: 'essentiel', nom: 'Essentiel',
    prixMensuel: 5_000, prixAnnuel: 50_000,
    maxUsers: '3 utilisateurs', maxSites: '1 site',
    features: ['Clients & Prospects', 'Devis & Commandes', 'Factures', 'Gestion des stocks', 'Fournisseurs & bons de commande', 'Dashboard basique', 'Support par email'],
  },
  {
    code: 'pro', nom: 'Pro',
    prixMensuel: 10_000, prixAnnuel: 100_000,
    maxUsers: '10 utilisateurs', maxSites: '3 sites', highlight: true,
    features: ['Tout Essentiel', 'Pipeline commercial (CRM)', 'Alertes de rupture de stock', 'Valorisation du stock', 'Score de santé financière avancé', 'Relances clients assistées', 'Avoirs', 'Support prioritaire'],
  },
  {
    code: 'business', nom: 'Business',
    prixMensuel: 20_000, prixAnnuel: 200_000,
    maxUsers: 'Utilisateurs illimités', maxSites: 'Sites illimités',
    features: ['Tout Pro', 'Reporting multi-sites', 'Reporting par utilisateur', 'Accès API', 'Account manager dédié'],
  },
] as const
const PLAN_ORDER = ['essentiel', 'pro', 'business'] as const
type PlanCode = typeof PLAN_ORDER[number]

const STATUS_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  essai:    { label: "Période d'essai", bg: '#fef9c3', color: '#b45309' },
  actif:    { label: 'Actif',           bg: '#dcfce7', color: '#15803d' },
  suspendu: { label: 'Suspendu',        bg: '#fee2e2', color: '#dc2626' },
  expire:   { label: 'Expiré',          bg: '#f1f5f9', color: '#94a3b8' },
  annule:   { label: 'Annulé',          bg: '#f1f5f9', color: '#94a3b8' },
}

const ACTION_LABEL: Record<string, string> = {
  'membre.ajoute': 'Membre ajouté', 'membre.role_modifie': 'Rôle modifié', 'membre.retire': 'Membre retiré',
  'entreprise.parametres_modifies': 'Paramètres modifiés', 'facture.creee': 'Facture créée',
  'facture.envoyee': 'Facture envoyée', 'facture.paiement': 'Paiement enregistré',
  'devis.cree': 'Devis créé', 'devis.envoye': 'Devis envoyé', 'commande.creee': 'Commande créée',
  'stock.mouvement': 'Mouvement stock',
}

// ── Tab types ────────────────────────────────────────────────────────────────
type TabId = 'company' | 'team' | 'sites' | 'security' | 'subscription' | 'journal' | 'appearance'
const TABS: { id: TabId; label: string; Icon: React.ElementType }[] = [
  { id: 'company',      label: 'Entreprise',  Icon: Buildings },
  { id: 'team',         label: 'Équipe',      Icon: Users },
  { id: 'sites',        label: 'Sites',       Icon: MapPin },
  { id: 'security',     label: 'Sécurité',    Icon: ShieldCheck },
  { id: 'subscription', label: 'Abonnement',  Icon: CreditCard },
  { id: 'appearance',   label: 'Apparence',   Icon: Palette },
  { id: 'journal',      label: 'Journal',     Icon: ClockCounterClockwise },
]

// ── Theme selector component ──────────────────────────────────────────────────
function ThemeSelector() {
  const { themeId, setTheme } = useThemeStore()
  return (
    <div style={cardCls}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
        <Palette size={15} weight="bold" color="#94a3b8" />
        <p style={{ ...sectionLabel, margin: 0 }}>Thème de couleur</p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        {THEMES.map((t) => (
          <button key={t.id} onClick={() => setTheme(t.id)} title={t.name}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <div style={{ position: 'relative', width: '40px', height: '40px', borderRadius: '50%', background: t.primary, boxShadow: themeId === t.id ? `0 0 0 3px #fff, 0 0 0 5px ${t.primary}` : '0 2px 6px rgba(0,0,0,.18)', transition: 'box-shadow 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {themeId === t.id && <Check size={18} weight="bold" color="#fff" />}
            </div>
            <span style={{ fontSize: '10px', fontWeight: 600, color: themeId === t.id ? 'var(--color-primary)' : '#94a3b8', whiteSpace: 'nowrap' }}>{t.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Shared input style ────────────────────────────────────────────────────────
const inputCls = {
  width: '100%', padding: '9px 12px', borderRadius: '8px',
  border: '1px solid #e2e8f0', background: '#fff', fontSize: '13px',
  color: '#334155', outline: 'none', boxSizing: 'border-box' as const,
  fontFamily: 'inherit', transition: 'border-color 0.15s',
}
const labelCls: React.CSSProperties = { display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '5px' }
const cardCls: React.CSSProperties = { background: '#fff', border: '1px solid #e9edf5', borderRadius: '16px', padding: '20px', boxShadow: '0 1px 3px rgba(0,0,0,.04)' }
const sectionLabel: React.CSSProperties = { margin: '0 0 14px', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }
const btnPrimary: React.CSSProperties = { padding: '9px 20px', borderRadius: '10px', border: 'none', background: 'var(--color-primary)', color: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }
const btnOutline: React.CSSProperties = { padding: '9px 20px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#fff', fontSize: '13px', fontWeight: 600, color: '#64748b', cursor: 'pointer' }

// ── Main component ────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const { isAdmin } = usePermissions()
  const companyFromStore = useAuthStore((s) => s.company)
  const currentUser = useAuthStore((s) => s.user)
  const refreshUser = useAuthStore((s) => s.refreshUser)
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()

  const initialTab = (TABS.map(t => t.id) as TabId[]).find((t) => t === searchParams.get('tab')) ?? 'company'
  const [activeTab, setActiveTab] = useState<TabId>(initialTab)
  const [editMode, setEditMode] = useState(false)
  const [form, setForm] = useState<Partial<Company>>({})
  const logoInputRef = useRef<HTMLInputElement>(null)

  const [profileEditMode, setProfileEditMode] = useState(false)
  const [profileForm, setProfileForm] = useState({ nom: '', prenom: '', email: '' })

  const profileMutation = useMutation({
    mutationFn: (data: { nom?: string; prenom?: string; email?: string }) => companyApi.updateProfile(data),
    onSuccess: (res) => {
      refreshUser(res.data)
      queryClient.invalidateQueries({ queryKey: ['company-members'] })
      setProfileEditMode(false)
    },
  })

  const { data: company } = useQuery({
    queryKey: ['company-me'],
    queryFn: () => companyApi.getMe().then((r) => r.data),
    placeholderData: companyFromStore as Company ?? undefined,
  })
  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: ['company-members'],
    queryFn: () => companyApi.getMembers().then((r) => r.data),
    enabled: activeTab === 'team',
  })

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Company>) => companyApi.updateMe(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['company-me'] }); setEditMode(false) },
  })
  const logoMutation = useMutation({
    mutationFn: (file: File) => companyApi.uploadLogo(file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['company-me'] }),
  })

  const handleEdit = () => {
    setForm({
      nom: company?.nom, telephone: company?.telephone ?? '', email: company?.email ?? '',
      adresse: company?.adresse ?? '', ninea: company?.ninea ?? '', rccm: company?.rccm ?? '',
      coordonneesPaiement: (company as any)?.coordonneesPaiement ?? '',
      mentionsCommerciales: (company as any)?.mentionsCommerciales ?? '',
    } as any)
    setEditMode(true)
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, fontFamily: 'var(--font-sans)' }}>
      <style>{`
        .st-input:focus { border-color: var(--color-primary) !important; box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 10%, transparent); }
        .st-tab:hover { background: #e9edf5; }
        .st-tab-active { background: #fff !important; color: var(--color-primary) !important; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
        .st-row:hover { background: #f8fafc; }
        .st-btn-ghost:hover { opacity: 0.8; }
        .st-plan-card:hover { border-color: var(--color-primary) !important; }
        .st-tab-label { display: inline; }
        @media(max-width:480px) { .st-tab-label { display: none; } }
      `}</style>

      {/* Header */}
      <div style={{ padding: 'clamp(14px,3vw,20px) clamp(12px,3vw,24px) 0', display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'clamp(17px,4vw,20px)', fontWeight: 800, color: '#1e293b' }}>Paramètres</h1>
          <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#94a3b8' }}>Gérez votre espace entreprise</p>
        </div>
      </div>

      <div style={{ padding: '0 clamp(12px,3vw,24px) clamp(12px,3vw,24px)', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>

        {/* Tabs — scrollable horizontalement sur mobile */}
        <div style={{ display: 'flex', gap: '4px', background: '#f1f5f9', borderRadius: '12px', padding: '4px', overflowX: 'auto', WebkitOverflowScrolling: 'touch' as any, scrollbarWidth: 'none' as any }}>
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} className={`st-tab${activeTab === id ? ' st-tab-active' : ''}`}
              onClick={() => setActiveTab(id)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: 'none', background: 'transparent', fontSize: '12px', fontWeight: 600, color: '#64748b', cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0, whiteSpace: 'nowrap' }}>
              <Icon size={14} weight="bold" />
              <span className="st-tab-label">{label}</span>
            </button>
          ))}
        </div>

        {/* ── Onglet Apparence ── */}
        {activeTab === 'appearance' && <ThemeSelector />}

        {/* ── Onglet Entreprise ── */}
        {activeTab === 'company' && company && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Alerte profil incomplet */}
            {(!company.ninea || !company.telephone) && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '14px 16px', borderRadius: '12px', background: '#fefce8', border: '1px solid #fde047' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b45309" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '1px' }}>
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <div>
                  <p style={{ margin: '0 0 3px', fontSize: '13px', fontWeight: 700, color: '#854d0e' }}>Profil incomplet</p>
                  <p style={{ margin: 0, fontSize: '12px', color: '#854d0e' }}>
                    {[!company.telephone && 'Numéro de téléphone', !company.ninea && 'NINEA'].filter(Boolean).join(' et ')} manquant{(!company.telephone && !company.ninea) ? 's' : ''}.
                    {isAdmin ? ' Cliquez sur Modifier pour compléter votre profil.' : ' Contactez un administrateur pour compléter le profil.'}
                  </p>
                </div>
              </div>
            )}
            {/* Mon profil */}
            <div style={cardCls}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <p style={{ ...sectionLabel, margin: 0 }}>Mon profil</p>
                {!profileEditMode && (
                  <button type="button" onClick={() => { setProfileForm({ nom: currentUser?.nom ?? '', prenom: currentUser?.prenom ?? '', email: currentUser?.email ?? '' }); setProfileEditMode(true) }}
                    style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                    <PencilSimple size={13} weight="bold" /> Modifier
                  </button>
                )}
              </div>
              {profileEditMode ? (
                <form onSubmit={(e) => { e.preventDefault(); profileMutation.mutate(profileForm) }} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={labelCls}>Prénom</label>
                      <input className="st-input" type="text" value={profileForm.prenom} onChange={(e) => setProfileForm({ ...profileForm, prenom: e.target.value })} style={inputCls} />
                    </div>
                    <div>
                      <label style={labelCls}>Nom</label>
                      <input className="st-input" type="text" value={profileForm.nom} onChange={(e) => setProfileForm({ ...profileForm, nom: e.target.value })} style={inputCls} />
                    </div>
                    <div>
                      <label style={labelCls}>Email</label>
                      <input className="st-input" type="email" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} style={inputCls} />
                    </div>
                  </div>
                  {profileMutation.isError && (
                    <p style={{ margin: 0, fontSize: '12px', color: '#dc2626' }}>Erreur lors de la mise à jour.</p>
                  )}
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="submit" disabled={profileMutation.isPending} style={{ ...btnPrimary, opacity: profileMutation.isPending ? 0.7 : 1 }}>
                      {profileMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
                    </button>
                    <button type="button" onClick={() => setProfileEditMode(false)} style={btnOutline}>Annuler</button>
                  </div>
                </form>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
                  {[
                    { label: 'Prénom', value: currentUser?.prenom ?? '—' },
                    { label: 'Nom', value: currentUser?.nom ?? '—' },
                    { label: 'Email', value: currentUser?.email ?? '—' },
                    { label: 'Rôle', value: ROLE_LABEL[currentUser?.companyRole ?? ''] ?? currentUser?.companyRole ?? '—' },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <p style={{ margin: '0 0 3px', fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</p>
                      <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>{value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Logo */}
            <div style={cardCls}>
              <p style={sectionLabel}>Logo de l'entreprise</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '64px', height: '64px', borderRadius: '14px', border: '1px solid #e9edf5', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                  {(company as any).logoUrl
                    ? <img src={(company as any).logoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    : <Buildings size={28} color="#cbd5e1" />}
                </div>
                <div>
                  <p style={{ margin: '0 0 3px', fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>Logo de l'entreprise</p>
                  <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#94a3b8' }}>Apparaît sur vos devis, factures et emails. PNG ou JPG, max 2 Mo.</p>
                  {isAdmin && (
                    <>
                      <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) logoMutation.mutate(f) }} />
                      <button type="button" onClick={() => logoInputRef.current?.click()} disabled={logoMutation.isPending}
                        style={{ ...btnOutline, padding: '7px 14px', fontSize: '12px' }}>
                        {logoMutation.isPending ? 'Upload…' : (company as any).logoUrl ? 'Changer le logo' : 'Ajouter un logo'}
                      </button>
                      {logoMutation.isSuccess && <span style={{ marginLeft: '8px', fontSize: '12px', color: '#16a34a' }}>Logo mis à jour</span>}
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Informations */}
            <div style={cardCls}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <p style={{ ...sectionLabel, margin: 0 }}>Informations de l'entreprise</p>
                {isAdmin && !editMode && (
                  <button type="button" onClick={handleEdit}
                    style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                    <PencilSimple size={13} weight="bold" /> Modifier
                  </button>
                )}
              </div>

              {editMode ? (
                <form onSubmit={(e) => { e.preventDefault(); updateMutation.mutate(form) }} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
                    {[
                      { key: 'nom', label: "Nom de l'entreprise", required: true },
                      { key: 'telephone', label: 'Téléphone' },
                      { key: 'email', label: 'Email' },
                      { key: 'adresse', label: 'Adresse' },
                      { key: 'ninea', label: 'NINEA' },
                      { key: 'rccm', label: 'RCCM' },
                    ].map(({ key, label, required }) => (
                      <div key={key}>
                        <label style={labelCls}>{label}</label>
                        <input className="st-input" type="text" required={required}
                          value={(form as any)[key] ?? ''}
                          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                          style={inputCls} />
                      </div>
                    ))}
                  </div>
                  <div>
                    <label style={labelCls}>Coordonnées de paiement (apparaissent sur les PDF)</label>
                    <textarea className="st-input" rows={3}
                      value={(form as any).coordonneesPaiement ?? ''}
                      onChange={(e) => setForm({ ...form, coordonneesPaiement: e.target.value } as any)}
                      style={{ ...inputCls, resize: 'vertical' }} />
                  </div>
                  <div>
                    <label style={labelCls}>Mentions commerciales (pied de page des PDF)</label>
                    <textarea className="st-input" rows={2}
                      value={(form as any).mentionsCommerciales ?? ''}
                      onChange={(e) => setForm({ ...form, mentionsCommerciales: e.target.value } as any)}
                      style={{ ...inputCls, resize: 'vertical' }} />
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="submit" disabled={updateMutation.isPending} style={{ ...btnPrimary, opacity: updateMutation.isPending ? 0.7 : 1 }}>
                      {updateMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
                    </button>
                    <button type="button" onClick={() => setEditMode(false)} style={btnOutline}>Annuler</button>
                  </div>
                </form>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
                  {[
                    { label: 'Nom', value: company.nom },
                    { label: 'Téléphone', value: company.telephone ?? '—' },
                    { label: 'Email', value: company.email ?? '—' },
                    { label: 'Adresse', value: company.adresse ?? '—' },
                    { label: 'NINEA', value: company.ninea ?? '—' },
                    { label: 'RCCM', value: company.rccm ?? '—' },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <p style={{ margin: '0 0 3px', fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</p>
                      <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>{value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Intégrations (dans onglet Entreprise) ── */}
        {activeTab === 'company' && company && isAdmin && (
          <PaytrackToggle company={company} />
        )}

        {/* ── Onglet Équipe ── */}
        {activeTab === 'team' && <TeamTab members={members as CompanyUser[]} isLoading={membersLoading} />}

        {/* ── Onglet Sites ── */}
        {activeTab === 'sites' && <SitesTab />}

        {/* ── Onglet Sécurité ── */}
        {activeTab === 'security' && (
          <div style={{ maxWidth: '560px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <ChangePasswordCard />
            <SecurityTab company={company} />
          </div>
        )}

        {/* ── Onglet Abonnement ── */}
        {activeTab === 'subscription' && <SubscriptionTab company={company} />}

        {/* ── Onglet Journal ── */}
        {activeTab === 'journal' && <ActivityLogTab />}
      </div>
    </div>
  )
}

// ── PaytrackToggle ────────────────────────────────────────────────────────────
function PaytrackToggle({ company }: { company: Company }) {
  const qc = useQueryClient()
  const paytrackMutation = useMutation({
    mutationFn: (actif: boolean) => companyApi.updateMe({ paytrackActif: actif } as any),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['company'] }) },
  })

  const actif = !!company.paytrackActif

  return (
    <div style={{ background: '#fff', border: '1px solid #e9edf5', borderRadius: '16px', padding: '20px', boxShadow: '0 1px 3px rgba(0,0,0,.04)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--color-primary)', flexShrink: 0 }}>
              <rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>
            </svg>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#1e293b' }}>Paiement en ligne — PayTrack</h3>
            <span style={{ padding: '2px 8px', borderRadius: '100px', fontSize: '10px', fontWeight: 700, background: actif ? '#dcfce7' : '#f1f5f9', color: actif ? '#16a34a' : '#94a3b8' }}>
              {actif ? 'Activé' : 'Désactivé'}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8', maxWidth: '480px' }}>
            Permet à vos clients de payer leurs factures en ligne via PayTrack. Nécessite que les variables d'environnement <code>PAYTRACK_API_URL</code>, <code>PAYTRACK_API_KEY</code> et <code>PAYTRACK_WEBHOOK_SECRET</code> soient configurées sur le serveur.
          </p>
        </div>
        <button
          onClick={() => paytrackMutation.mutate(!actif)}
          disabled={paytrackMutation.isPending}
          style={{ padding: '8px 20px', borderRadius: '10px', border: 'none', background: actif ? '#fee2e2' : 'var(--color-primary)', color: actif ? '#dc2626' : '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer', opacity: paytrackMutation.isPending ? 0.6 : 1, flexShrink: 0 }}>
          {paytrackMutation.isPending ? '…' : actif ? 'Désactiver' : 'Activer'}
        </button>
      </div>
    </div>
  )
}

// ── TeamTab ───────────────────────────────────────────────────────────────────
const EMPTY_MEMBER: CreateMemberPayload = { nom: '', prenom: '', telephone: '', password: '', companyRole: 'commercial', email: '' }

function TeamTab({ members, isLoading }: { members: CompanyUser[]; isLoading: boolean }) {
  const { isAdmin } = usePermissions()
  const currentUserId = useAuthStore((s) => s.user?.id)
  const qc = useQueryClient()
  const [showInvite, setShowInvite] = useState(false)
  const [form, setForm] = useState<CreateMemberPayload>(EMPTY_MEMBER)
  const [confirmRemove, setConfirmRemove] = useState<number | null>(null)
  const [editingRole, setEditingRole] = useState<number | null>(null)
  const [pendingRole, setPendingRole] = useState<string>('')
  const [showPass, setShowPass] = useState(false)

  const invalidate = () => qc.invalidateQueries({ queryKey: ['company-members'] })

  const createMutation = useMutation({
    mutationFn: (data: CreateMemberPayload) => companyApi.createMember(data),
    onSuccess: () => { invalidate(); setShowInvite(false); setForm(EMPTY_MEMBER) },
  })
  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: number; role: string }) => companyApi.updateMemberRole(id, role),
    onSuccess: () => { invalidate(); setEditingRole(null) },
  })
  const removeMutation = useMutation({
    mutationFn: (id: number) => companyApi.removeMember(id),
    onSuccess: () => { invalidate(); setConfirmRemove(null) },
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>
          {members.length} membre{members.length > 1 ? 's' : ''} dans l'équipe
        </p>
        {isAdmin && !showInvite && (
          <button onClick={() => setShowInvite(true)}
            style={{ ...btnPrimary, display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '12px' }}>
            <Plus size={13} weight="bold" /> Inviter un membre
          </button>
        )}
      </div>

      {/* Formulaire invitation */}
      {showInvite && (
        <div style={cardCls}>
          <p style={sectionLabel}>Nouveau membre</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px', marginBottom: '12px' }}>
            {([{ key: 'prenom', label: 'Prénom *', type: 'text' }, { key: 'nom', label: 'Nom *', type: 'text' }, { key: 'telephone', label: 'Téléphone *', type: 'tel' }, { key: 'email', label: 'Email', type: 'email' }] as const).map(({ key, label, type }) => (
              <div key={key}>
                <label style={labelCls}>{label}</label>
                <input className="st-input" type={type} value={(form as any)[key] ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} style={inputCls} />
              </div>
            ))}
            <div>
              <label style={labelCls}>Mot de passe provisoire *</label>
              <div style={{ position: 'relative' }}>
                <input className="st-input" type={showPass ? 'text' : 'password'} value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  style={{ ...inputCls, paddingRight: '36px' }} autoComplete="new-password" />
                <button type="button" onClick={() => setShowPass(v => !v)}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', display: 'flex' }}>
                  {showPass ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <div>
              <label style={labelCls}>Rôle *</label>
              <select className="st-input" value={form.companyRole}
                onChange={(e) => setForm((f) => ({ ...f, companyRole: e.target.value }))}
                style={{ ...inputCls, appearance: 'none' }}>
                {COMPANY_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r] ?? r}</option>)}
              </select>
            </div>
          </div>
          {createMutation.isError && (
            <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#dc2626' }}>
              {(createMutation.error as any)?.response?.data?.error ?? 'Erreur lors de la création.'}
            </p>
          )}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={() => createMutation.mutate(form)}
              disabled={createMutation.isPending || !form.nom || !form.prenom || !form.telephone || !form.password}
              style={{ ...btnPrimary, opacity: (createMutation.isPending || !form.nom || !form.prenom || !form.telephone || !form.password) ? 0.6 : 1 }}>
              {createMutation.isPending ? 'Création…' : 'Créer le membre'}
            </button>
            <button onClick={() => { setShowInvite(false); setForm(EMPTY_MEMBER) }} style={btnOutline}>Annuler</button>
          </div>
        </div>
      )}

      {/* Table membres */}
      <div style={{ ...cardCls, padding: 0, overflow: 'hidden' }}>
        {isLoading ? (
          <div style={{ padding: '48px', textAlign: 'center', fontSize: '13px', color: '#94a3b8' }}>Chargement…</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '520px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e9edf5' }}>
                  {['Membre', 'Rôle', 'Contact', ...(isAdmin ? ['Actions'] : [])].map((h) => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: '10px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const badge = ROLE_BADGE[m.companyRole ?? 'readonly'] ?? ROLE_BADGE.readonly
                  return (
                    <tr key={m.id} className="st-row" style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.12s' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 700, fontSize: '13px', color: '#1e293b' }}>{m.prenom} {m.nom}</div>
                        {(m as any).statut !== 'actif' && <span style={{ fontSize: '10px', color: '#dc2626', fontWeight: 600 }}>{(m as any).statut}</span>}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        {isAdmin && editingRole === m.id ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <select value={pendingRole} onChange={(e) => setPendingRole(e.target.value)}
                              style={{ ...inputCls, width: 'auto', padding: '5px 8px', fontSize: '12px' }}>
                              {COMPANY_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                            </select>
                            <button onClick={() => roleMutation.mutate({ id: m.id, role: pendingRole })} disabled={roleMutation.isPending}
                              style={{ fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>Ok</button>
                            <button onClick={() => setEditingRole(null)}
                              style={{ fontSize: '12px', color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
                          </div>
                        ) : m.companyRole ? (
                          <span style={{ padding: '3px 10px', borderRadius: '100px', fontSize: '11px', fontWeight: 700, background: badge.bg, color: badge.color }}>
                            {ROLE_LABEL[m.companyRole] ?? m.companyRole}
                          </span>
                        ) : <span style={{ fontSize: '12px', color: '#94a3b8' }}>—</span>}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12px', color: '#64748b' }}>
                        <div>{m.telephone}</div>
                        {m.email && <div style={{ color: '#94a3b8' }}>{m.email}</div>}
                      </td>
                      {isAdmin && (
                        <td style={{ padding: '12px 16px' }}>
                          {m.id !== currentUserId ? (
                            confirmRemove === m.id ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '11px', color: '#dc2626', fontWeight: 600 }}>Confirmer ?</span>
                                <button onClick={() => removeMutation.mutate(m.id)} disabled={removeMutation.isPending}
                                  style={{ fontSize: '11px', color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>Oui</button>
                                <button onClick={() => setConfirmRemove(null)}
                                  style={{ fontSize: '11px', color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer' }}>Non</button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <button onClick={() => { setEditingRole(m.id); setPendingRole(m.companyRole ?? 'readonly') }}
                                  style={{ fontSize: '11px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                                  Rôle
                                </button>
                                <button onClick={() => setConfirmRemove(m.id)}
                                  style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '11px', color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                                  <Trash size={12} /> Retirer
                                </button>
                              </div>
                            )
                          ) : (
                            <span style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>Vous</span>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

// ── SitesTab ──────────────────────────────────────────────────────────────────
function SitesTab() {
  const { isAdmin } = usePermissions()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [editSite, setEditSite] = useState<Site | null>(null)
  const [form, setForm] = useState({ nom: '', adresse: '' })

  const { data: sites = [], isLoading } = useQuery({
    queryKey: ['sites'],
    queryFn: () => sitesApi.list().then((r) => r.data),
  })
  const invalidate = () => qc.invalidateQueries({ queryKey: ['sites'] })

  const createMutation = useMutation({
    mutationFn: (data: { nom: string; adresse?: string }) => sitesApi.create(data),
    onSuccess: () => { invalidate(); setShowForm(false); setForm({ nom: '', adresse: '' }) },
  })
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<Site> }) => sitesApi.update(id, data),
    onSuccess: () => { invalidate(); setEditSite(null) },
  })

  function openEdit(site: Site) { setEditSite(site); setForm({ nom: site.nom, adresse: site.adresse ?? '' }) }

  return (
    <div style={cardCls}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <p style={{ ...sectionLabel, margin: 0 }}>Sites / Entrepôts</p>
        {isAdmin && !showForm && !editSite && (
          <button onClick={() => { setShowForm(true); setForm({ nom: '', adresse: '' }) }}
            style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
            <Plus size={13} weight="bold" /> Ajouter un site
          </button>
        )}
      </div>

      {(showForm || editSite) && (
        <form onSubmit={(e) => { e.preventDefault(); editSite ? updateMutation.mutate({ id: editSite.id, data: form }) : createMutation.mutate(form) }}
          style={{ background: '#f8fafc', borderRadius: '12px', padding: '16px', border: '1px solid #e9edf5', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={sectionLabel}>{editSite ? 'Modifier le site' : 'Nouveau site'}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
            <div>
              <label style={labelCls}>Nom *</label>
              <input className="st-input" type="text" required value={form.nom}
                onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
                placeholder="Ex : Entrepôt Dakar" style={inputCls} />
            </div>
            <div>
              <label style={labelCls}>Adresse</label>
              <input className="st-input" type="text" value={form.adresse}
                onChange={(e) => setForm((f) => ({ ...f, adresse: e.target.value }))}
                placeholder="Ex : Plateau, Dakar" style={inputCls} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="submit" disabled={createMutation.isPending || updateMutation.isPending}
              style={{ ...btnPrimary, opacity: (createMutation.isPending || updateMutation.isPending) ? 0.7 : 1 }}>
              {createMutation.isPending || updateMutation.isPending ? 'Enregistrement…' : editSite ? 'Modifier' : 'Créer'}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setEditSite(null) }} style={btnOutline}>Annuler</button>
          </div>
        </form>
      )}

      {isLoading ? (
        <p style={{ textAlign: 'center', fontSize: '13px', color: '#94a3b8', padding: '24px 0' }}>Chargement…</p>
      ) : (sites as Site[]).length === 0 ? (
        <p style={{ textAlign: 'center', fontSize: '13px', color: '#94a3b8', padding: '24px 0' }}>Aucun site configuré</p>
      ) : (
        <div>
          {(sites as Site[]).map((site, i) => (
            <div key={site.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderTop: i === 0 ? 'none' : '1px solid #f1f5f9' }}>
              <div>
                <p style={{ margin: '0 0 2px', fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>{site.nom}</p>
                {site.adresse && <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>{site.adresse}</p>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ padding: '3px 10px', borderRadius: '100px', fontSize: '11px', fontWeight: 700, background: site.statut === 'actif' ? '#dcfce7' : '#f1f5f9', color: site.statut === 'actif' ? '#15803d' : '#94a3b8' }}>
                  {site.statut === 'actif' ? 'Actif' : 'Inactif'}
                </span>
                {isAdmin && (
                  <button onClick={() => openEdit(site)}
                    style={{ fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                    Modifier
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── ChangePasswordCard ────────────────────────────────────────────────────────
function ChangePasswordCard() {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNext, setShowNext] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const mutation = useMutation({
    mutationFn: () => authApi.changePassword(form.current, form.next),
    onSuccess: () => {
      setSuccess('Mot de passe mis à jour.')
      setForm({ current: '', next: '', confirm: '' })
      setOpen(false)
    },
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Erreur lors du changement.'),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (form.next.length < 6) { setError('Le nouveau mot de passe doit contenir au moins 6 caractères.'); return }
    if (form.next !== form.confirm) { setError('Les mots de passe ne correspondent pas.'); return }
    mutation.mutate()
  }

  return (
    <div style={cardCls}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: open ? '16px' : '0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Lock size={15} weight="bold" color="#94a3b8" />
          <p style={{ ...sectionLabel, margin: 0 }}>Mot de passe</p>
        </div>
        {!open && (
          <button type="button" onClick={() => { setOpen(true); setSuccess(''); setError('') }}
            style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
            <PencilSimple size={13} weight="bold" /> Modifier
          </button>
        )}
      </div>
      {success && !open && (
        <p style={{ margin: 0, fontSize: '12px', color: '#16a34a', fontWeight: 600 }}>{success}</p>
      )}
      {open && (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[
            { key: 'current', label: 'Mot de passe actuel', show: showCurrent, toggle: () => setShowCurrent(v => !v) },
            { key: 'next',    label: 'Nouveau mot de passe', show: showNext,    toggle: () => setShowNext(v => !v) },
            { key: 'confirm', label: 'Confirmer le nouveau mot de passe', show: showNext, toggle: () => setShowNext(v => !v) },
          ].map(({ key, label, show, toggle }) => (
            <div key={key}>
              <label style={labelCls}>{label}</label>
              <div style={{ position: 'relative' }}>
                <input className="st-input" type={show ? 'text' : 'password'}
                  value={(form as any)[key]}
                  onChange={(e) => setForm(f => ({ ...f, [key]: e.target.value }))}
                  style={{ ...inputCls, paddingRight: '36px' }} autoComplete={key === 'current' ? 'current-password' : 'new-password'} />
                <button type="button" onClick={toggle}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', display: 'flex' }}>
                  {show ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          ))}
          {error && <p style={{ margin: 0, fontSize: '12px', color: '#dc2626' }}>{error}</p>}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="submit" disabled={mutation.isPending} style={{ ...btnPrimary, opacity: mutation.isPending ? 0.7 : 1 }}>
              {mutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <button type="button" onClick={() => { setOpen(false); setError('') }} style={btnOutline}>Annuler</button>
          </div>
        </form>
      )}
    </div>
  )
}

// ── SecurityTab ───────────────────────────────────────────────────────────────
type TwoFactorPhase = 'idle' | 'email-code' | 'totp-qr' | 'totp-code' | 'disable-email-code' | 'disable-totp-code'

function SecurityTab({ company }: { company: Company | undefined }) {
  const refreshUser = useAuthStore((s) => s.refreshUser)
  const currentUser = useAuthStore((s) => s.user)

  const is2faEnabled = !!(currentUser?.twoFactorEnabled)
  const method = currentUser?.twoFactorMethod ?? null
  const companyEmail = company?.email ?? null

  const [phase, setPhase] = useState<TwoFactorPhase>('idle')
  const [code, setCode] = useState('')
  const [qrCode, setQrCode] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const reset = () => { setPhase('idle'); setCode(''); setQrCode(''); setError('') }

  const on2faSuccess = (data: any, msg: string) => {
    refreshUser({ twoFactorEnabled: data.twoFactorEnabled, twoFactorMethod: data.twoFactorMethod ?? null })
    reset(); setSuccess(msg)
  }

  // ── Email OTP mutations ──
  const sendEmailMutation = useMutation({
    mutationFn: () => companyApi.send2faEmailCode(),
    onSuccess: () => { setPhase('email-code'); setError('') },
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Erreur lors de l\'envoi du code.'),
  })
  const sendDisableEmailMutation = useMutation({
    mutationFn: () => companyApi.send2faEmailCode(),
    onSuccess: () => { setPhase('disable-email-code'); setError('') },
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Erreur lors de l\'envoi du code.'),
  })
  const enableEmailMutation = useMutation({
    mutationFn: (c: string) => companyApi.enable2faEmail(c),
    onSuccess: (res) => on2faSuccess(res.data, 'Vérification par email activée.'),
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Code invalide ou expiré.'),
  })
  const disableEmailMutation = useMutation({
    mutationFn: (c: string) => companyApi.disable2faEmail(c),
    onSuccess: (res) => on2faSuccess(res.data, 'Vérification par email désactivée.'),
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Code invalide ou expiré.'),
  })

  // ── TOTP mutations ──
  const setupTotpMutation = useMutation({
    mutationFn: () => companyApi.setup2faTotp(),
    onSuccess: (res) => { setQrCode((res.data as any).qrCode); setPhase('totp-qr'); setError('') },
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Erreur lors de la configuration.'),
  })
  const enableTotpMutation = useMutation({
    mutationFn: (c: string) => companyApi.enable2faTotp(c),
    onSuccess: (res) => on2faSuccess(res.data, 'Google Authenticator activé.'),
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Code invalide. Vérifiez votre application.'),
  })
  const disableTotpMutation = useMutation({
    mutationFn: (c: string) => companyApi.disable2faTotp(c),
    onSuccess: (res) => on2faSuccess(res.data, 'Google Authenticator désactivé.'),
    onError: (err: any) => setError(err?.response?.data?.error ?? 'Code invalide. Vérifiez votre application.'),
  })

  const busy = sendEmailMutation.isPending || sendDisableEmailMutation.isPending ||
    enableEmailMutation.isPending || disableEmailMutation.isPending ||
    setupTotpMutation.isPending || enableTotpMutation.isPending || disableTotpMutation.isPending

  const handleVerify = () => {
    if (!code.trim()) return
    setError('')
    if (phase === 'email-code') enableEmailMutation.mutate(code)
    else if (phase === 'disable-email-code') disableEmailMutation.mutate(code)
    else if (phase === 'totp-qr' || phase === 'totp-code') enableTotpMutation.mutate(code)
    else if (phase === 'disable-totp-code') disableTotpMutation.mutate(code)
  }

  // ── Shared code input block ──
  const CodeInput = ({ label, resend }: { label: string; resend?: () => void }) => (
    <div style={{ padding: '16px', borderRadius: '12px', border: '1px solid #e9edf5', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>{label}</p>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <input className="st-input" type="text" inputMode="numeric" maxLength={6} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" autoFocus
          style={{ ...inputCls, width: '120px', textAlign: 'center', letterSpacing: '0.25em', fontFamily: 'monospace', fontSize: '18px', fontWeight: 700 }} />
        <button onClick={handleVerify} disabled={busy || code.length < 6}
          style={{ ...btnPrimary, opacity: (busy || code.length < 6) ? 0.6 : 1 }}>
          {busy ? 'Vérification…' : 'Confirmer'}
        </button>
        <button onClick={reset} style={{ fontSize: '12px', color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer' }}>Annuler</button>
      </div>
      {resend && (
        <button onClick={resend} disabled={busy}
          style={{ fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontWeight: 600, width: 'fit-content' }}>
          Renvoyer un code
        </button>
      )}
      {error && <p style={{ margin: 0, fontSize: '12px', color: '#dc2626' }}>{error}</p>}
    </div>
  )

  return (
    <div style={cardCls}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <p style={{ ...sectionLabel, margin: 0 }}>Authentification à deux facteurs</p>
        <span style={{ padding: '3px 12px', borderRadius: '100px', fontSize: '11px', fontWeight: 700,
          background: is2faEnabled ? '#dcfce7' : '#f1f5f9',
          color: is2faEnabled ? '#15803d' : '#94a3b8' }}>
          {is2faEnabled ? (method === 'totp' ? '2FA — Authenticator' : '2FA — Email') : '2FA désactivée'}
        </span>
      </div>

      {success && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#dcfce7', color: '#15803d', fontSize: '12px', marginBottom: '14px', fontWeight: 600 }}>{success}</div>
      )}

      {/* État : 2FA désactivée → choisir la méthode */}
      {!is2faEnabled && phase === 'idle' && (
        <>
          <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#64748b' }}>
            Ajoutez une deuxième couche de protection à la connexion.
          </p>

          {!companyEmail && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '12px 14px', borderRadius: '10px', background: '#fef9c3', border: '1px solid #fde047', fontSize: '12px', color: '#854d0e', marginBottom: '16px' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: '1px' }}><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              <span>Configurez l'email de l'entreprise (onglet <strong>Entreprise</strong>) pour activer la 2FA par email.</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
            {/* Carte email */}
            <div style={{ border: '1.5px solid #e9edf5', borderRadius: '14px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>Par email</p>
                  <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>Code à usage unique</p>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: 1.5 }}>
                Un code est envoyé à <strong>{companyEmail ?? 'l\'email de l\'entreprise'}</strong> à chaque connexion.
              </p>
              <button onClick={() => { setSuccess(''); setError(''); sendEmailMutation.mutate() }}
                disabled={busy || !companyEmail}
                style={{ ...btnPrimary, fontSize: '12px', padding: '8px 16px', opacity: (busy || !companyEmail) ? 0.5 : 1 }}>
                {busy && sendEmailMutation.isPending ? 'Envoi…' : 'Activer'}
              </button>
            </div>

            {/* Carte TOTP */}
            <div style={{ border: '1.5px solid #e9edf5', borderRadius: '14px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>Google Authenticator</p>
                  <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>Code TOTP (30 secondes)</p>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: 1.5 }}>
                Scannez un QR code avec Google Authenticator, Authy ou toute application TOTP.
              </p>
              <button onClick={() => { setSuccess(''); setError(''); setupTotpMutation.mutate() }}
                disabled={busy}
                style={{ ...btnPrimary, fontSize: '12px', padding: '8px 16px', opacity: busy ? 0.5 : 1 }}>
                {busy && setupTotpMutation.isPending ? 'Génération…' : 'Configurer'}
              </button>
            </div>
          </div>
          {error && <p style={{ margin: '12px 0 0', fontSize: '12px', color: '#dc2626' }}>{error}</p>}
        </>
      )}

      {/* Phase : code OTP email pour activation */}
      {phase === 'email-code' && (
        <CodeInput
          label={`Un code a été envoyé à ${companyEmail}. Saisissez-le pour activer la 2FA par email.`}
          resend={() => { setCode(''); sendEmailMutation.mutate() }}
        />
      )}

      {/* Phase : QR code TOTP */}
      {phase === 'totp-qr' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
            Scannez ce QR code avec <strong>Google Authenticator</strong>, <strong>Authy</strong> ou toute application TOTP, puis entrez le code affiché.
          </p>
          {qrCode && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <img src={qrCode} alt="QR Code 2FA" style={{ width: '180px', height: '180px', border: '8px solid #fff', borderRadius: '12px', boxShadow: '0 2px 12px rgba(0,0,0,.1)' }} />
            </div>
          )}
          <CodeInput label="Entrez le code à 6 chiffres affiché dans votre application." />
        </div>
      )}

      {/* État : 2FA activée */}
      {is2faEnabled && phase === 'idle' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 16px', borderRadius: '12px', background: '#f0fdf4', border: '1px solid #bbf7d0', marginBottom: '16px' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <div>
              <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#15803d' }}>
                {method === 'totp' ? 'Google Authenticator actif' : `Vérification par email active`}
              </p>
              {method === 'email' && companyEmail && (
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#15803d', opacity: 0.8 }}>{companyEmail}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => {
              setSuccess(''); setError('')
              if (method === 'email') sendDisableEmailMutation.mutate()
              else setPhase('disable-totp-code')
            }}
            disabled={busy}
            style={{ ...btnOutline, border: '1px solid #fca5a5', color: '#dc2626', fontSize: '12px', opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Envoi…' : 'Désactiver la 2FA'}
          </button>
          {error && <p style={{ margin: '12px 0 0', fontSize: '12px', color: '#dc2626' }}>{error}</p>}
        </>
      )}

      {/* Phase : code OTP email pour désactivation */}
      {phase === 'disable-email-code' && (
        <CodeInput
          label={`Un code a été envoyé à ${companyEmail}. Saisissez-le pour désactiver la 2FA.`}
          resend={() => { setCode(''); sendDisableEmailMutation.mutate() }}
        />
      )}

      {/* Phase : code TOTP pour désactivation */}
      {phase === 'disable-totp-code' && (
        <CodeInput label="Entrez le code affiché dans votre application Authenticator pour désactiver la 2FA." />
      )}
    </div>
  )
}

// ── SubscriptionTab ───────────────────────────────────────────────────────────
function SubscriptionTab({ company }: { company: Company | undefined }) {
  const { isAdmin } = usePermissions()
  const sub  = (company as any)?.subscription
  const plan = sub?.plan

  const [cycle, setCycle] = useState<'mensuel' | 'annuel'>('mensuel')
  const [checkoutDone, setCheckoutDone] = useState(false)
  const [cancelConfirm, setCancelConfirm] = useState(false)

  const subscribeMutation = useMutation({
    mutationFn: () => companyApi.subscribeDexpay(cycle),
    onSuccess: (res) => {
      const url = (res.data as any).checkoutUrl
      if (url) window.open(url, '_blank', 'noopener')
      setCheckoutDone(true)
    },
  })
  const cancelMutation = useMutation({
    mutationFn: () => companyApi.cancelDexpay(),
    onSuccess: () => setCancelConfirm(false),
  })

  const currentCode: PlanCode = (plan?.code as PlanCode | undefined) ?? 'essentiel'
  const currentIdx = PLAN_ORDER.indexOf(currentCode)
  const canPay = isAdmin && sub && ['essai', 'expire', 'suspendu'].includes(sub.statut)
  const isActive = sub?.statut === 'actif'
  const isEssai  = sub?.statut === 'essai'
  const statusMeta = STATUS_BADGE[sub?.statut] ?? STATUS_BADGE.annule

  const daysLeft = isEssai && sub.dateFinEssai
    ? Math.max(0, Math.ceil((new Date(sub.dateFinEssai).getTime() - Date.now()) / 86_400_000))
    : null

  if (!sub) {
    return <div style={{ ...cardCls, textAlign: 'center', padding: '48px' }}>
      <p style={{ margin: 0, fontSize: '14px', color: '#94a3b8' }}>Aucune information d'abonnement disponible.</p>
    </div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* Bannière essai restant */}
      {isEssai && daysLeft !== null && (
        <div style={{ padding: '16px 20px', borderRadius: '14px', background: daysLeft <= 3 ? '#fff5f5' : '#fefce8', border: `1px solid ${daysLeft <= 3 ? '#fca5a5' : '#fde047'}`, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: daysLeft <= 3 ? '#fee2e2' : '#fef9c3', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <span style={{ fontSize: '22px', fontWeight: 900, color: daysLeft <= 3 ? '#dc2626' : '#b45309', fontFamily: 'monospace', lineHeight: 1 }}>{daysLeft}</span>
            </div>
            <div>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: daysLeft <= 3 ? '#dc2626' : '#92400e' }}>
                {daysLeft === 0 ? "Essai expiré aujourd'hui" : `${daysLeft} jour${daysLeft > 1 ? 's' : ''} d'essai restant${daysLeft > 1 ? 's' : ''}`}
              </p>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: daysLeft <= 3 ? '#dc2626' : '#b45309', opacity: 0.8 }}>
                Fin d'essai : {fmtDate(sub.dateFinEssai)}
              </p>
            </div>
          </div>
          {canPay && isAdmin && (
            <button onClick={() => subscribeMutation.mutate()} disabled={subscribeMutation.isPending}
              style={{ padding: '9px 20px', borderRadius: '10px', border: 'none', background: 'var(--color-primary)', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
              {subscribeMutation.isPending ? 'Ouverture…' : 'Activer maintenant'}
            </button>
          )}
        </div>
      )}

      {/* Abonnement actuel */}
      <div style={cardCls}>
        <p style={sectionLabel}>Abonnement actuel</p>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
          <span style={{ fontSize: '24px', fontWeight: 800, color: 'var(--color-primary)' }}>{plan?.nom ?? plan?.code ?? (isEssai ? "Essai gratuit" : "—")}</span>
          <span style={{ padding: '3px 12px', borderRadius: '100px', fontSize: '11px', fontWeight: 700, background: statusMeta.bg, color: statusMeta.color }}>
            {statusMeta.label}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '16px', marginBottom: canPay || isActive ? '20px' : '0' }}>
          {plan && (
          <div>
            <p style={{ margin: '0 0 3px', fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Prix mensuel</p>
            <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>{plan.prixMensuel > 0 ? fmtFCFA(plan.prixMensuel) + ' / mois' : 'Gratuit'}</p>
          </div>
          )}
          <div>
            <p style={{ margin: '0 0 3px', fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Cycle actuel</p>
            <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#1e293b', textTransform: 'capitalize' }}>{sub.cycle ?? '—'}</p>
          </div>
          {sub.dateFinEssai && (
            <div>
              <p style={{ margin: '0 0 3px', fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Fin d'essai</p>
              <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>{fmtDate(sub.dateFinEssai)}</p>
            </div>
          )}
          {sub.dateFinPeriode && (
            <div>
              <p style={{ margin: '0 0 3px', fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Renouvellement</p>
              <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>{fmtDate(sub.dateFinPeriode)}</p>
            </div>
          )}
        </div>

        {/* Paiement Dexpay */}
        {canPay && isAdmin && (
          <div style={{ padding: '16px', borderRadius: '12px', background: 'color-mix(in srgb, var(--color-primary) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--color-primary) 20%, transparent)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: 'var(--color-primary)' }}>Activer votre abonnement {plan?.nom ?? 'Essentiel'}</p>

            {checkoutDone ? (
              <div>
                <p style={{ margin: '0 0 8px', fontSize: '13px', color: '#64748b' }}>Votre fenêtre de paiement Dexpay a été ouverte. L'abonnement sera activé automatiquement après confirmation.</p>
                <button onClick={() => { setCheckoutDone(false); subscribeMutation.reset() }}
                  style={{ fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                  Relancer le paiement →
                </button>
              </div>
            ) : (
              <>
                {/* Toggle cycle */}
                <div style={{ display: 'flex', gap: '4px', background: '#f1f5f9', borderRadius: '10px', padding: '4px', width: 'fit-content' }}>
                  {(['mensuel', 'annuel'] as const).map((c) => (
                    <button key={c} onClick={() => setCycle(c)}
                      style={{ padding: '7px 16px', borderRadius: '7px', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', background: cycle === c ? '#fff' : 'transparent', color: cycle === c ? 'var(--color-primary)' : '#64748b', boxShadow: cycle === c ? '0 1px 3px rgba(0,0,0,.08)' : 'none' }}>
                      {c === 'mensuel' ? 'Mensuel' : 'Annuel'}
                      {c === 'annuel' && <span style={{ marginLeft: '6px', fontSize: '10px', fontWeight: 700, color: '#16a34a' }}>−17%</span>}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontSize: '28px', fontWeight: 800, color: '#1e293b' }}>
                      {plan ? fmtFCFA(cycle === 'annuel' ? plan.prixAnnuel : plan.prixMensuel) : '—'}
                    </span>
                    <span style={{ fontSize: '12px', color: '#94a3b8', marginLeft: '4px' }}>/ {cycle === 'annuel' ? 'an' : 'mois'}</span>
                  </div>
                  <button onClick={() => subscribeMutation.mutate()} disabled={subscribeMutation.isPending}
                    style={{ ...btnPrimary, display: 'flex', alignItems: 'center', gap: '8px', opacity: subscribeMutation.isPending ? 0.7 : 1 }}>
                    <ArrowSquareOut size={15} weight="bold" />
                    {subscribeMutation.isPending ? 'Ouverture…' : 'Payer via Dexpay'}
                  </button>
                </div>

                {subscribeMutation.isError && (
                  <p style={{ margin: 0, fontSize: '12px', color: '#dc2626' }}>
                    {(subscribeMutation.error as any)?.response?.data?.error ?? 'Erreur lors de l\'initialisation du paiement.'}
                  </p>
                )}
                <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>Vous serez redirigé vers Dexpay. L'activation est automatique après confirmation.</p>
              </>
            )}
          </div>
        )}

        {/* Résiliation */}
        {isActive && isAdmin && (
          <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #f1f5f9' }}>
            {cancelConfirm ? (
              <div style={{ padding: '16px', borderRadius: '12px', border: '1px solid #fca5a5', background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <p style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#dc2626' }}>Confirmer la résiliation ?</p>
                <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>L'abonnement restera actif jusqu'à la fin de la période en cours ({fmtDate(sub.dateFinPeriode)}). Aucun remboursement ne sera effectué.</p>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}
                    style={{ padding: '9px 18px', borderRadius: '9px', border: 'none', background: '#dc2626', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer', opacity: cancelMutation.isPending ? 0.6 : 1 }}>
                    {cancelMutation.isPending ? 'Résiliation…' : 'Oui, résilier'}
                  </button>
                  <button onClick={() => setCancelConfirm(false)} style={btnOutline}>Non, garder l'abonnement</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setCancelConfirm(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '9px', border: '1px solid #fca5a5', background: '#fff5f5', color: '#dc2626', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                <Trash size={13} weight="bold" />
                Résilier mon abonnement
              </button>
            )}
            {cancelMutation.isError && (
              <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#dc2626' }}>
                {(cancelMutation.error as any)?.response?.data?.error ?? 'Erreur lors de la résiliation. Contactez le support.'}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Comparaison des plans */}
      <div style={cardCls}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <p style={{ ...sectionLabel, margin: 0 }}>Toutes les formules</p>
          <div style={{ display: 'flex', gap: '4px', background: '#f1f5f9', borderRadius: '10px', padding: '4px' }}>
            {(['mensuel', 'annuel'] as const).map((c) => (
              <button key={c} onClick={() => setCycle(c)}
                style={{ padding: '6px 14px', borderRadius: '7px', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', background: cycle === c ? '#fff' : 'transparent', color: cycle === c ? 'var(--color-primary)' : '#64748b', boxShadow: cycle === c ? '0 1px 3px rgba(0,0,0,.08)' : 'none' }}>
                {c === 'mensuel' ? 'Mensuel' : 'Annuel −17%'}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '14px' }}>
          {PLANS.map((p, idx) => {
            const isCurrent = p.code === currentCode
            const isUpgrade = idx > currentIdx
            const prix = cycle === 'annuel' ? p.prixAnnuel : p.prixMensuel

            return (
              <div key={p.code} className="st-plan-card"
                style={{ position: 'relative', border: isCurrent ? '2px solid var(--color-primary)' : (p as any).highlight ? '2px solid #818cf8' : '1px solid #e9edf5', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', background: isCurrent ? 'color-mix(in srgb, var(--color-primary) 4%, #fff)' : '#fff', transition: 'border-color 0.15s' }}>

                {(p as any).highlight && (
                  <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', background: '#818cf8', color: '#fff', fontSize: '10px', fontWeight: 700, padding: '3px 12px', borderRadius: '100px', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                    <Star size={10} weight="fill" /> Recommandé
                  </div>
                )}
                {isCurrent && (
                  <span style={{ position: 'absolute', top: '12px', right: '12px', fontSize: '10px', fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Votre plan</span>
                )}

                <div>
                  <p style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 800, color: '#1e293b' }}>{p.nom}</p>
                  <p style={{ margin: '0 0 4px' }}>
                    <span style={{ fontSize: '22px', fontWeight: 800, color: '#1e293b' }}>{fmtFCFA(prix)}</span>
                    <span style={{ fontSize: '11px', color: '#94a3b8', marginLeft: '3px' }}>/ {cycle === 'annuel' ? 'an' : 'mois'}</span>
                  </p>
                  <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>{p.maxUsers} · {p.maxSites}</p>
                </div>

                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                  {p.features.map((f) => (
                    <li key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', fontSize: '12px', color: '#334155' }}>
                      <CheckCircle size={14} weight="fill" color="#16a34a" style={{ flexShrink: 0, marginTop: '1px' }} /> {f}
                    </li>
                  ))}
                </ul>

                {isCurrent ? (
                  <div style={{ padding: '9px', borderRadius: '8px', border: '1px solid #e9edf5', textAlign: 'center', fontSize: '12px', color: '#94a3b8', fontWeight: 600 }}>Plan actuel</div>
                ) : isUpgrade ? (
                  <a href={`mailto:contact@ataaba.sn?subject=Upgrade Naatalix vers ${p.nom}`}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '9px', borderRadius: '8px', background: 'var(--color-primary)', color: '#fff', fontSize: '12px', fontWeight: 700, textDecoration: 'none' }}>
                    Passer au {p.nom} <ArrowRight size={13} weight="bold" />
                  </a>
                ) : (
                  <div style={{ padding: '9px', borderRadius: '8px', background: '#f8fafc', textAlign: 'center', fontSize: '12px', color: '#94a3b8' }}>Plan inférieur</div>
                )}
              </div>
            )
          })}
        </div>

        <p style={{ margin: '16px 0 0', textAlign: 'center', fontSize: '11px', color: '#94a3b8' }}>
          Pour changer de formule, contactez{' '}
          <a href="mailto:contact@ataaba.sn" style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 600 }}>contact@ataaba.sn</a>
        </p>
      </div>
    </div>
  )
}

// ── ActivityLogTab ────────────────────────────────────────────────────────────
function ActivityLogTab() {
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['activity-log', page],
    queryFn: () => companyApi.getActivityLog({ page, limit: 30 }).then((r) => r.data as any),
  })

  const rows: any[] = data?.data ?? []
  const total: number = data?.total ?? 0
  const totalPages: number = data?.totalPages ?? 1

  const fmtDateTime = (iso: string) =>
    new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })

  return (
    <div style={{ ...cardCls, padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid #e9edf5' }}>
        <p style={{ ...sectionLabel, margin: 0 }}>Journal d'activité</p>
        {total > 0 && <span style={{ fontSize: '12px', color: '#94a3b8' }}>{total} entrée{total > 1 ? 's' : ''}</span>}
      </div>

      {isLoading ? (
        <div style={{ padding: '48px', textAlign: 'center', fontSize: '13px', color: '#94a3b8' }}>Chargement…</div>
      ) : rows.length === 0 ? (
        <div style={{ padding: '48px', textAlign: 'center', fontSize: '13px', color: '#94a3b8' }}>Aucune activité enregistrée.</div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '480px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e9edf5' }}>
                  {['Date', 'Auteur', 'Action', 'Détails'].map((h) => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: '10px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="st-row" style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.12s' }}>
                    <td style={{ padding: '10px 16px', fontSize: '11px', color: '#94a3b8', whiteSpace: 'nowrap', fontFamily: 'monospace' }}>{fmtDateTime(r.createdAt)}</td>
                    <td style={{ padding: '10px 16px', fontSize: '12px', fontWeight: 600, color: '#1e293b' }}>
                      {r.auteur ?? <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Système</span>}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{ padding: '3px 8px', borderRadius: '6px', background: '#f1f5f9', fontSize: '11px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                        {ACTION_LABEL[r.action] ?? r.action}
                      </span>
                    </td>
                    <td style={{ padding: '10px 16px', fontSize: '11px', color: '#94a3b8', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.details ? Object.entries(r.details).map(([k, v]) => (
                        <span key={k} style={{ marginRight: '8px' }}><span style={{ color: '#cbd5e1' }}>{k}:</span> {String(v)}</span>
                      )) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderTop: '1px solid #e9edf5' }}>
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                style={{ fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: page === 1 ? 'not-allowed' : 'pointer', opacity: page === 1 ? 0.4 : 1, fontWeight: 600 }}>
                ← Précédent
              </button>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>Page {page} / {totalPages}</span>
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                style={{ fontSize: '12px', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: page === totalPages ? 'not-allowed' : 'pointer', opacity: page === totalPages ? 0.4 : 1, fontWeight: 600 }}>
                Suivant →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
