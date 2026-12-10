import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

export const adminApi = axios.create({ baseURL: BASE_URL })

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('naatalix_admin_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

adminApi.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('naatalix_admin_token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export const backofficeApi = {
  // Stats
  getStats: () =>
    adminApi.get<PlatformStats>('/backoffice/stats'),

  // Companies
  listCompanies: (params?: AdminCompanyParams) =>
    adminApi.get<{ data: AdminCompany[]; total: number; page: number; totalPages: number }>(
      '/backoffice/companies', { params }
    ),
  getCompany: (id: number) =>
    adminApi.get<AdminCompanyDetail>(`/backoffice/companies/${id}`),
  getCompanyMembers: (id: number) =>
    adminApi.get<AdminMember[]>(`/backoffice/companies/${id}/members`),
  getSubscriptionHistory: (id: number) =>
    adminApi.get<SubscriptionHistoryEntry[]>(`/backoffice/companies/${id}/subscription/history`),
  suspendCompany: (id: number, motif?: string) =>
    adminApi.patch(`/backoffice/companies/${id}/suspend`, { motif: motif ?? null }),
  reactivateCompany: (id: number) =>
    adminApi.patch(`/backoffice/companies/${id}/reactivate`, {}),
  changePlan: (id: number, planId: number, cycle?: 'mensuel' | 'annuel') =>
    adminApi.patch(`/backoffice/companies/${id}/subscription/plan`, { planId, cycle }),
  renewSubscription: (id: number, cycle?: 'mensuel' | 'annuel', note?: string) =>
    adminApi.post(`/backoffice/companies/${id}/subscription/renew`, { cycle, note }),
  extendTrial: (id: number, jours: number) =>
    adminApi.post(`/backoffice/companies/${id}/trial/extend`, { jours }),

  // Plans
  listPlans: () =>
    adminApi.get<AdminPlan[]>('/backoffice/plans').then(r => r.data),

  // Staff
  listStaff: () =>
    adminApi.get<AdminStaff[]>('/backoffice/staff'),
  createStaff: (data: CreateStaffPayload) =>
    adminApi.post<AdminStaff>('/backoffice/staff', data),
  setStaffStatus: (id: number, statut: 'actif' | 'suspendu') =>
    adminApi.patch(`/backoffice/staff/${id}/status`, { statut }),

  // Plans
  createPlan: (data: Record<string, unknown>) =>
    adminApi.post('/backoffice/plans', data),
  updatePlan: (id: number, data: Record<string, unknown>) =>
    adminApi.put(`/backoffice/plans/${id}`, data),

  // Tickets
  listTickets: (params?: { statut?: string; priorite?: string; companyId?: number; page?: number }) =>
    adminApi.get<{ data: unknown[]; total: number; page: number; totalPages: number }>('/backoffice/tickets', { params }).then(r => r.data),
  getTicket: (id: number) =>
    adminApi.get(`/backoffice/tickets/${id}`).then(r => r.data),
  replyTicket: (id: number, data: { message: string; interne: boolean }) =>
    adminApi.post(`/backoffice/tickets/${id}/messages`, data).then(r => r.data),
  updateTicket: (id: number, data: { statut?: string; priorite?: string }) =>
    adminApi.patch(`/backoffice/tickets/${id}`, data).then(r => r.data),

  // Audit
  listAuditLogs: (params?: { action?: string; page?: number; limit?: number }) =>
    adminApi.get('/backoffice/audit-logs', { params }).then(r => r.data),

  // Integrations — supervision DexPay (abonnements)
  listDexpayEvents: (params?: IntegrationParams) =>
    adminApi.get<IntegrationPage<DexpayEvent>>('/backoffice/integrations/dexpay/events', { params }).then(r => r.data),

  // 2FA staff (self-service) — le staff appelant agit sur son propre compte
  setup2FA: () =>
    adminApi.post<{ otpauthUrl: string; qrCodeDataUrl: string }>('/backoffice/2fa/setup').then(r => r.data),
  confirm2FA: (code: string) =>
    adminApi.post('/backoffice/2fa/confirm', { code }).then(r => r.data),
  disable2FA: (code: string) =>
    adminApi.post('/backoffice/2fa/disable', { code }).then(r => r.data),
  // Superadmin uniquement — réinitialise la 2FA d'un autre membre du staff
  resetStaff2FA: (id: number) =>
    adminApi.post(`/backoffice/staff/${id}/2fa/reset`).then(r => r.data),
}

// ── Types ─────────────────────────────────────────────────────────────────────

// Shape réelle retournée par GET /backoffice/stats
export interface PlatformStats {
  entreprises: number
  utilisateursEntreprises: number
  abonnementsParStatut: {
    essai: number
    actif: number
    suspendu: number
    expire: number
    annule: number
  }
  revenuMensuelRecurrent: number
  nouveauCeMois: number
}

// Shape réelle retournée par GET /backoffice/companies (liste)
export interface AdminCompany {
  id: number
  nom: string
  telephone?: string | null
  email?: string | null
  statut: string
  createdAt: string
  membresCount?: number
  abonnement?: {
    statut: string
    statutEffectif: string
    plan?: { id: number; code: string; nom: string } | null
    cycle?: string | null
    dateFinEssai?: string | null
    dateFinPeriode?: string | null
    motifSuspension?: string | null
  } | null
}

// Shape réelle retournée par GET /backoffice/companies/:id
export interface AdminCompanyDetail {
  company: {
    id: number
    nom: string
    ninea?: string | null
    rccm?: string | null
    adresse?: string | null
    telephone?: string | null
    email?: string | null
    statut: string
    createdAt: string
  }
  abonnement?: {
    statut: string
    statutEffectif: string
    plan?: { id: number; code: string; nom: string } | null
    cycle?: string | null
    dateFinEssai?: string | null
    dateFinPeriode?: string | null
    motifSuspension?: string | null
  } | null
  usage?: {
    membres: number
    clients: number
    produits: number
    devis: number
    commandes: number
    factures: number
    fournisseurs: number
  }
}

export interface AdminMember {
  id: number
  nom: string
  prenom: string
  telephone?: string | null
  email?: string | null
  companyRole: string
  statut?: string
  createdAt?: string
}

// Shape réelle retournée par GET /backoffice/companies/:id/subscription/history (SubscriptionEvent)
export interface SubscriptionHistoryEntry {
  id: number
  companyId: number
  type: string
  fromPlanId?: number | null
  toPlanId?: number | null
  statut?: string | null
  actorUserId?: number | null
  note?: string | null
  createdAt: string
}

export interface AdminCompanyParams {
  page?: number
  limit?: number
  search?: string
  statutAbonnement?: string
  sort?: string
}

export interface AdminPlan {
  id: number
  code: string
  nom: string
  prixMensuel: number
  prixAnnuel: number
  maxUtilisateurs: number | null
  maxSites: number | null
  essaiJours: number
  actif: boolean
  features: string
}

export interface AdminStaff {
  id: number
  nom: string
  prenom: string
  telephone: string
  email?: string | null
  platformRole: 'superadmin' | 'support' | 'readonly'
  statut: 'actif' | 'suspendu'
  createdAt: string
}

export interface CreateStaffPayload {
  nom: string
  prenom: string
  telephone: string
  password: string
  platformRole: 'superadmin' | 'support' | 'readonly'
}

export interface IntegrationParams {
  statut?: string
  companyId?: number
  page?: number
  limit?: number
}

export interface IntegrationPage<T> {
  data: T[]
  total: number
  page: number
  totalPages: number
}

export interface DexpayEvent {
  id: number
  eventId: string
  type: string
  companyId: number | null
  statut: 'traite' | 'ignore' | 'anomalie'
  message: string
  createdAt: string
}
