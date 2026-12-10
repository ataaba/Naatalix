import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

export const api = axios.create({ baseURL: BASE_URL })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('naatalix_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const url: string = err.config?.url ?? ''
    if (err.response?.status === 401 && !url.includes('/change-password')) {
      localStorage.removeItem('naatalix_token')
      window.location.href = '/login'
    }
    if (err.response?.status === 402 && err.response?.data?.code === 'SUBSCRIPTION_INACTIVE') {
      window.location.href = '/settings?tab=subscription'
    }
    return Promise.reject(err)
  }
)

// ── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  login: (identifier: string, password: string) =>
    api.post<LoginResponse>('/auth/login', { telephone: identifier, email: identifier, password }),
  verifyOtp: (tempToken: string, code: string) =>
    api.post<LoginResponse>('/auth/2fa/verify', { tempToken, code }),
  logout: () => api.post('/auth/logout'),
  forgotPassword: (email: string) =>
    api.post<{ message: string; devToken?: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) =>
    api.post<{ message: string }>('/auth/reset-password', { token, password }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<{ message: string }>('/auth/change-password', { currentPassword, newPassword }),
}

// ── Company ───────────────────────────────────────────────────────────────────
export const companyApi = {
  register: (data: RegisterPayload) =>
    api.post<LoginResponse>('/companies/register', data),
  getMe: () => api.get<Company>('/companies/me'),
  updateMe: (data: Partial<Company>) => api.put<Company>('/companies/me', data),
  uploadLogo: (file: File) => {
    const form = new FormData()
    form.append('logo', file)
    return api.post<{ logoUrl: string }>('/companies/me/logo', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  getActivityLog: (params?: PaginationParams) =>
    api.get('/companies/me/activity-log', { params }),
  getMembers: () => api.get<CompanyUser[]>('/companies/members'),
  createMember: (data: CreateMemberPayload) =>
    api.post<CompanyUser>('/companies/members', data),
  updateMemberRole: (id: number, companyRole: string) =>
    api.patch(`/companies/members/${id}/role`, { companyRole }),
  removeMember: (id: number) => api.delete(`/companies/members/${id}`),
  subscribeDexpay: (cycle: 'mensuel' | 'annuel') =>
    api.post<{ checkoutUrl: string; dexpaySubscriptionId: string }>(
      '/companies/me/subscription/dexpay/subscribe', { cycle }
    ),
  cancelDexpay: () => api.post('/companies/me/subscription/dexpay/cancel'),
  send2faEmailCode: () => api.post('/companies/me/2fa/email/send-code'),
  enable2faEmail: (code: string) => api.post('/companies/me/2fa/email/enable', { code }),
  disable2faEmail: (code: string) => api.post('/companies/me/2fa/email/disable', { code }),
  setup2faTotp: () => api.post<{ qrCode: string; secret: string }>('/companies/me/2fa/totp/setup'),
  enable2faTotp: (code: string) => api.post('/companies/me/2fa/totp/enable', { code }),
  disable2faTotp: (code: string) => api.post('/companies/me/2fa/totp/disable', { code }),
  updateProfile: (data: { email?: string; nom?: string; prenom?: string; hasSeenOnboarding?: boolean }) =>
    api.patch<CompanyUser>('/companies/me/profile', data),
}

// ── Support tickets ───────────────────────────────────────────────────────────
export const supportApi = {
  listMyTickets: (params?: { statut?: string }) =>
    api.get<SupportTicket[]>('/support/tickets', { params }),
  getMyTicket: (id: number) =>
    api.get<SupportTicketDetail>(`/support/tickets/${id}`),
  createTicket: (data: { sujet: string; message: string; categorie?: string; priorite?: string }) =>
    api.post<SupportTicket>('/support/tickets', data),
  replyMyTicket: (id: number, message: string) =>
    api.post<SupportTicketMessage>(`/support/tickets/${id}/messages`, { message }),
}

export interface SupportTicket {
  id: number
  sujet: string
  categorie: string
  priorite: string
  statut: string
  createdAt: string
  updatedAt: string
}

export interface SupportTicketMessage {
  id: number
  ticketId: number
  authorType: 'company_user' | 'staff'
  message: string
  interne: boolean
  createdAt: string
}

export interface SupportTicketDetail extends SupportTicket {
  messages: SupportTicketMessage[]
}

// ── CRM — Clients ─────────────────────────────────────────────────────────────
export const customersApi = {
  list: (params?: CustomerParams) => api.get<PaginatedResponse<Customer>>('/crm/customers', { params }),
  get: (id: number) => api.get<Customer>(`/crm/customers/${id}`),
  create: (data: Partial<Customer>) => api.post<{ customer: Customer }>('/crm/customers', data),
  update: (id: number, data: Partial<Customer>) => api.put<Customer>(`/crm/customers/${id}`, data),
  convert: (id: number) => api.patch(`/crm/customers/${id}/convert`),
  checkDuplicate: (params: { nom?: string; telephone?: string; email?: string }) =>
    api.get<{ duplicate: boolean; customer?: Customer }>('/crm/customers/check-duplicate', { params }),
  getStatement: (id: number) => api.get(`/crm/customers/${id}/statement`),
  getStatementPdf: (id: number) =>
    api.get(`/crm/customers/${id}/statement/pdf`, { responseType: 'blob' }),
  listContacts: (id: number) => api.get<Contact[]>(`/crm/customers/${id}/contacts`),
  createContact: (id: number, data: Partial<Contact>) =>
    api.post<Contact>(`/crm/customers/${id}/contacts`, data),
  updateContact: (contactId: number, data: Partial<Contact>) =>
    api.put<Contact>(`/crm/contacts/${contactId}`, data),
  deleteContact: (contactId: number) => api.delete(`/crm/contacts/${contactId}`),
  export: () => api.get('/crm/customers/export', { responseType: 'blob' }),
}

// ── CRM — Devis ───────────────────────────────────────────────────────────────
export const quotesApi = {
  list: (params?: QuoteParams) => api.get<{ data: Quote[]; total: number }>('/crm/quotes', { params }),
  get: (id: number) => api.get<Quote>(`/crm/quotes/${id}`),
  create: (data: CreateQuotePayload) => api.post<Quote>('/crm/quotes', data),
  update: (id: number, data: Partial<Quote>) => api.put<Quote>(`/crm/quotes/${id}`, data),
  addLine: (id: number, data: QuoteLine) => api.post<QuoteLine>(`/crm/quotes/${id}/lines`, data),
  updateLine: (id: number, lineId: number, data: Partial<QuoteLine>) =>
    api.put<QuoteLine>(`/crm/quotes/${id}/lines/${lineId}`, data),
  deleteLine: (id: number, lineId: number) => api.delete(`/crm/quotes/${id}/lines/${lineId}`),
  send: (id: number) => api.patch(`/crm/quotes/${id}/send`),
  accept: (id: number) => api.patch(`/crm/quotes/${id}/accept`),
  refuse: (id: number) => api.patch(`/crm/quotes/${id}/refuse`),
  expire: (id: number) => api.patch(`/crm/quotes/${id}/expire`),
  convertToOrder: (id: number) => api.post(`/crm/quotes/${id}/convert-to-order`),
  getPdf: (id: number) => api.get(`/crm/quotes/${id}/pdf`, { responseType: 'blob' }),
  export: () => api.get('/crm/quotes/export', { responseType: 'blob' }),
}

// ── CRM — Factures ────────────────────────────────────────────────────────────
export const invoicesApi = {
  list: (params?: InvoiceParams) => api.get<{ data: Invoice[]; total: number }>('/crm/invoices', { params }),
  get: (id: number) => api.get<Invoice>(`/crm/invoices/${id}`),
  create: (data: CreateInvoicePayload) => api.post<Invoice>('/crm/invoices', data),
  update: (id: number, data: Partial<CreateInvoicePayload>) => api.put<Invoice>(`/crm/invoices/${id}`, data),
  addLine: (id: number, data: QuoteLine) => api.post<QuoteLine>(`/crm/invoices/${id}/lines`, data),
  updateLine: (id: number, lineId: number, data: Partial<QuoteLine>) =>
    api.put<QuoteLine>(`/crm/invoices/${id}/lines/${lineId}`, data),
  deleteLine: (id: number, lineId: number) => api.delete(`/crm/invoices/${id}/lines/${lineId}`),
  send: (id: number) => api.patch(`/crm/invoices/${id}/send`),
  cancel: (id: number) => api.patch(`/crm/invoices/${id}/cancel`),
  recordPayment: (id: number, data: PaymentPayload) =>
    api.post(`/crm/invoices/${id}/payments`, data),
  listPayments: (id: number) => api.get(`/crm/invoices/${id}/payments`),
  getPaymentReceipt: (id: number, paymentId: number) =>
    api.get(`/crm/invoices/${id}/payments/${paymentId}/receipt`, { responseType: 'blob' }),
  createCreditNote: (id: number) => api.post(`/crm/invoices/${id}/credit-note`),
  initiatePaytrack: (id: number) => api.post(`/crm/invoices/${id}/paytrack/pay`),
  listPaytrackTransactions: (id: number) => api.get(`/crm/invoices/${id}/paytrack`),
  getPdf: (id: number) => api.get(`/crm/invoices/${id}/pdf`, { responseType: 'blob' }),
  export: () => api.get('/crm/invoices/export', { responseType: 'blob' }),
}

// ── CRM — Fournisseurs ────────────────────────────────────────────────────────
export const suppliersApi = {
  list: (params?: SuppliersParams) =>
    api.get<{ data: Supplier[]; total: number }>('/crm/suppliers', { params }),
  get: (id: number) => api.get<SupplierWithProducts>(`/crm/suppliers/${id}`),
  getStatement: (id: number) => api.get<SupplierStatement>(`/crm/suppliers/${id}/statement`),
  create: (data: Partial<Supplier>) => api.post<Supplier>('/crm/suppliers', data),
  update: (id: number, data: Partial<Supplier>) =>
    api.put<Supplier>(`/crm/suppliers/${id}`, data),
  listContacts: (id: number) => api.get<Contact[]>(`/crm/suppliers/${id}/contacts`),
  createContact: (id: number, data: Partial<Contact>) =>
    api.post<Contact>(`/crm/suppliers/${id}/contacts`, data),
  updateContact: (contactId: number, data: Partial<Contact>) =>
    api.put<Contact>(`/crm/supplier-contacts/${contactId}`, data),
  deleteContact: (contactId: number) => api.delete(`/crm/supplier-contacts/${contactId}`),
  listProducts: (id: number) => api.get<SupplierProduct[]>(`/crm/suppliers/${id}/products`),
  linkProduct: (id: number, data: Partial<SupplierProduct>) =>
    api.post<SupplierProduct>(`/crm/suppliers/${id}/products`, data),
  updateProduct: (spId: number, data: Partial<SupplierProduct>) =>
    api.put(`/crm/supplier-products/${spId}`, data),
  deleteProduct: (spId: number) => api.delete(`/crm/supplier-products/${spId}`),
  export: () => api.get('/crm/suppliers/export', { responseType: 'blob' }),
}

// ── Produits & Catalogue ─────────────────────────────────────────────────────
export const productsApi = {
  list: (params?: ProductParams) =>
    api.get<{ data: Product[]; total: number }>('/crm/products', { params }),
  get: (id: number) => api.get<Product>(`/crm/products/${id}`),
  create: (data: Partial<Product>) => api.post<Product>('/crm/products', data),
  update: (id: number, data: Partial<Product>) => api.put<Product>(`/crm/products/${id}`, data),
  export: () => api.get('/crm/products/export', { responseType: 'blob' }),
}

// ── Stock ─────────────────────────────────────────────────────────────────────
export const stockApi = {
  list: (params?: StockParams) =>
    api.get<{ data: StockItem[]; total: number; page: number; totalPages: number }>(
      '/crm/stock',
      { params },
    ),
  getAlerts: () => api.get<StockItem[]>('/crm/stock/alerts'),
  getValuation: (siteId?: number) =>
    api.get<StockValuation>('/crm/stock/valuation', { params: siteId ? { siteId } : undefined }),
  setThreshold: (id: number, seuilAlerte: number) =>
    api.put(`/crm/stock/${id}/threshold`, { seuilAlerte }),
  listMovements: (params?: StockMovementParams) =>
    api.get<{ data: StockMovement[]; total: number }>('/crm/stock/movements', { params }),
  createMovement: (data: CreateMovementPayload) =>
    api.post<StockMovement>('/crm/stock/movements', data),
  recordInventaire: (data: InventairePayload) =>
    api.post('/crm/stock/inventaire', data),
  export: () => api.get('/crm/stock/export', { responseType: 'blob' }),
}

// ── Sites ─────────────────────────────────────────────────────────────────────
export const sitesApi = {
  list: () => api.get<Site[]>('/crm/sites'),
  create: (data: { nom: string; adresse?: string }) => api.post<Site>('/crm/sites', data),
  update: (id: number, data: Partial<Site>) => api.put<Site>(`/crm/sites/${id}`, data),
}

// ── Pipeline — Étapes & Opportunités ─────────────────────────────────────────
export const pipelineStagesApi = {
  list: () => api.get<PipelineStage[]>('/crm/pipeline-stages'),
  create: (data: { nom: string; ordre?: number }) => api.post<PipelineStage>('/crm/pipeline-stages', data),
  update: (id: number, data: Partial<PipelineStage>) =>
    api.put<PipelineStage>(`/crm/pipeline-stages/${id}`, data),
  delete: (id: number) => api.delete(`/crm/pipeline-stages/${id}`),
}

export const opportunitiesApi = {
  list: (params?: OpportunityParams) =>
    api.get<{ data: Opportunity[]; total: number; page: number; totalPages: number }>(
      '/crm/opportunities', { params }
    ),
  get: (id: number) => api.get<Opportunity>(`/crm/opportunities/${id}`),
  create: (data: CreateOpportunityPayload) => api.post<Opportunity>('/crm/opportunities', data),
  update: (id: number, data: Partial<CreateOpportunityPayload>) =>
    api.put<Opportunity>(`/crm/opportunities/${id}`, data),
  moveStage: (id: number, stageId: number) =>
    api.patch<Opportunity>(`/crm/opportunities/${id}/stage`, { stageId }),
  getForecast: () => api.get<ForecastData>('/crm/opportunities/forecast'),
}

// ── Achats — Bons de commande ─────────────────────────────────────────────────
export const purchaseOrdersApi = {
  list: (params?: PurchaseOrderParams) =>
    api.get<{ data: PurchaseOrder[]; total: number; page: number; totalPages: number }>(
      '/crm/purchase-orders',
      { params },
    ),
  get: (id: number) => api.get<PurchaseOrder>(`/crm/purchase-orders/${id}`),
  create: (data: CreatePurchaseOrderPayload) =>
    api.post<PurchaseOrder>('/crm/purchase-orders', data),
  update: (id: number, data: Partial<CreatePurchaseOrderPayload>) =>
    api.put<PurchaseOrder>(`/crm/purchase-orders/${id}`, data),
  addLine: (id: number, data: PurchaseOrderLine) =>
    api.post<PurchaseOrderLine>(`/crm/purchase-orders/${id}/lines`, data),
  updateLine: (id: number, lineId: number, data: Partial<PurchaseOrderLine>) =>
    api.put<PurchaseOrderLine>(`/crm/purchase-orders/${id}/lines/${lineId}`, data),
  deleteLine: (id: number, lineId: number) =>
    api.delete(`/crm/purchase-orders/${id}/lines/${lineId}`),
  send: (id: number) => api.patch(`/crm/purchase-orders/${id}/send`),
  confirm: (id: number) => api.patch(`/crm/purchase-orders/${id}/confirm`),
  receive: (id: number) => api.patch(`/crm/purchase-orders/${id}/receive`),
  cancel: (id: number) => api.patch(`/crm/purchase-orders/${id}/cancel`),
  listPayments: (id: number) => api.get(`/crm/purchase-orders/${id}/payments`),
  recordPayment: (id: number, data: PurchasePaymentPayload) =>
    api.post(`/crm/purchase-orders/${id}/payments`, data),
  getPdf: (id: number) =>
    api.get(`/crm/purchase-orders/${id}/pdf`, { responseType: 'blob' }),
  export: () => api.get('/crm/purchase-orders/export', { responseType: 'blob' }),
}

// ── CRM — Commandes ───────────────────────────────────────────────────────────
export const ordersApi = {
  list: (params?: OrderParams) =>
    api.get<{ data: SalesOrder[]; total: number }>('/crm/orders', { params }),
  get: (id: number) => api.get<SalesOrder>(`/crm/orders/${id}`),
  create: (data: CreateOrderPayload) => api.post<SalesOrder>('/crm/orders', data),
  update: (id: number, data: Partial<CreateOrderPayload>) =>
    api.put<SalesOrder>(`/crm/orders/${id}`, data),
  addLine: (id: number, data: QuoteLine) => api.post<QuoteLine>(`/crm/orders/${id}/lines`, data),
  updateLine: (id: number, lineId: number, data: Partial<QuoteLine>) =>
    api.put<QuoteLine>(`/crm/orders/${id}/lines/${lineId}`, data),
  deleteLine: (id: number, lineId: number) => api.delete(`/crm/orders/${id}/lines/${lineId}`),
  confirm: (id: number) => api.patch(`/crm/orders/${id}/confirm`),
  startPreparation: (id: number) => api.patch(`/crm/orders/${id}/start-preparation`),
  deliver: (id: number) => api.patch(`/crm/orders/${id}/deliver`),
  cancel: (id: number) => api.patch(`/crm/orders/${id}/cancel`),
  convertToInvoice: (id: number) => api.post(`/crm/orders/${id}/convert-to-invoice`),
  getPdf: (id: number) => api.get(`/crm/orders/${id}/pdf`, { responseType: 'blob' }),
  getDeliveryNote: (id: number) =>
    api.get(`/crm/orders/${id}/delivery-note`, { responseType: 'blob' }),
  export: () => api.get('/crm/orders/export', { responseType: 'blob' }),
}

// ── CRM — Dashboard ───────────────────────────────────────────────────────────
export const dashboardApi = {
  get: (periode?: string) =>
    api.get<DashboardData>('/crm/dashboard', { params: periode ? { periode } : undefined }),
}

// ── CRM — Tâches ─────────────────────────────────────────────────────────────
export const tasksApi = {
  list: (params?: TaskParams) =>
    api.get<{ data: CrmTask[]; total: number }>('/crm/tasks', { params }),
  get: (id: number) => api.get<CrmTask>(`/crm/tasks/${id}`),
  create: (data: Partial<CrmTask>) => api.post<CrmTask>('/crm/tasks', data),
  update: (id: number, data: Partial<CrmTask>) => api.put<CrmTask>(`/crm/tasks/${id}`, data),
  complete: (id: number) => api.patch(`/crm/tasks/${id}/complete`),
  reschedule: (id: number, data: { dateEcheance: string; motif?: string }) =>
    api.patch(`/crm/tasks/${id}/reschedule`, data),
  cancel: (id: number, data: { motif?: string }) =>
    api.patch(`/crm/tasks/${id}/cancel`, data),
  assign: (id: number, data: { userId: number }) =>
    api.patch(`/crm/tasks/${id}/assign`, data),
}

// ── Score de santé financière & Simulations ───────────────────────────────────
export const profitabilityApi = {
  getScore: (periode?: string) =>
    api.get('/crm/profitability/score', { params: periode ? { periode } : undefined }),
  getScoreHistory: () => api.get('/crm/profitability/score/historique'),
  getTresorerie: (params?: { semaines?: number; soldeActuel?: number }) =>
    api.get('/crm/profitability/tresorerie', { params }),

  // Simulations de rentabilité (Pro+)
  listSimulations: (params?: PaginationParams) =>
    api.get('/crm/profitability/simulations', { params }),
  getSimulation: (id: number) => api.get(`/crm/profitability/simulations/${id}`),
  createSimulation: (data: Partial<Simulation>) =>
    api.post('/crm/profitability/simulations', data),
  updateSimulation: (id: number, data: Partial<Simulation>) =>
    api.put(`/crm/profitability/simulations/${id}`, data),
  archiveSimulation: (id: number) =>
    api.patch(`/crm/profitability/simulations/${id}/archive`),
  restoreSimulation: (id: number) =>
    api.patch(`/crm/profitability/simulations/${id}/restore`),
  duplicateSimulation: (id: number) =>
    api.post(`/crm/profitability/simulations/${id}/duplicate`),
  addCost: (id: number, data: Partial<SimulationCost>) =>
    api.post(`/crm/profitability/simulations/${id}/costs`, data),
  updateCost: (id: number, costId: number, data: Partial<SimulationCost>) =>
    api.put(`/crm/profitability/simulations/${id}/costs/${costId}`, data),
  deleteCost: (id: number, costId: number) =>
    api.delete(`/crm/profitability/simulations/${id}/costs/${costId}`),
  targetProfit: (id: number, data: { targetProfit: number }) =>
    api.post(`/crm/profitability/simulations/${id}/target-profit`, data),
  getScenarios: (id: number) =>
    api.get(`/crm/profitability/simulations/${id}/scenarios`),
  sensitivityAnalysis: (id: number, data: Record<string, unknown>) =>
    api.post(`/crm/profitability/simulations/${id}/sensitivity`, data),
  discountSimulation: (id: number, data: { remisePct: number }) =>
    api.post(`/crm/profitability/simulations/${id}/discount-simulation`, data),
  getPrevisionnelVsReel: (id: number) =>
    api.get(`/crm/profitability/simulations/${id}/previsionnel-vs-reel`),
  compareSimulations: (ids: number[]) =>
    api.get('/crm/profitability/simulations/compare', { params: { ids: ids.join(',') } }),
  supplierComparison: (params?: Record<string, unknown>) =>
    api.get('/crm/profitability/supplier-comparison', { params }),
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  totalPages: number
  limit: number
}
export interface PaginationParams { page?: number; limit?: number }

export interface LoginResponse {
  token: string
  user: CompanyUser
  company?: Company
  requiresTwoFactor?: boolean
  tempToken?: string
}

export interface RegisterPayload {
  companyNom: string
  nom: string
  prenom: string
  telephone: string
  password: string
  email?: string
}

export interface CompanyUser {
  id: number
  nom: string
  prenom: string
  telephone: string
  email?: string | null
  role: string
  companyId?: number | null
  companyRole?: 'admin' | 'manager' | 'commercial' | 'finance' | 'stock' | 'readonly' | null
  hasSeenOnboarding?: boolean
  twoFactorEnabled?: boolean
  twoFactorMethod?: 'email' | 'totp' | null
}

export interface Company {
  id: number
  nom: string
  telephone: string
  email?: string | null
  adresse?: string | null
  ninea?: string | null
  rccm?: string | null
  logoUrl?: string | null
  paytrackActif?: boolean
}

export interface Customer {
  id: number
  companyId: number
  nom: string
  type: 'particulier' | 'entreprise'
  statut: 'prospect' | 'client'
  telephone?: string | null
  email?: string | null
  adresse?: string | null
  segment?: string | null
  notes?: string | null
  assignedToUserId?: number | null
  convertedAt?: string | null
  createdAt: string
}

export interface CrmTask {
  id: number
  companyId: number
  type: 'tache' | 'rappel' | 'rendez_vous'
  titre: string
  description?: string | null
  customerId?: number | null
  opportunityId?: number | null
  assignedToUserId?: number | null
  lieu?: string | null
  dateEcheance?: string | null
  statut: 'a_faire' | 'fait' | 'reporte' | 'annule'
  rappelActif: boolean
  customer?: { id: number; nom: string }
  opportunity?: { id: number; nom: string }
  createdAt: string
}

export interface Quote {
  id: number
  numero: string
  statut: 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire'
  customerId: number
  customer?: Customer
  siteId?: number | null
  sousTotal: number
  remiseGlobale: number
  totalTaxes: number
  totalTTC: number
  notes?: string | null
  dateValidite?: string | null
  lignes?: QuoteLine[]
  createdAt: string
}

export interface QuoteLine {
  id?: number
  designation: string
  quantite: number
  prixUnitaire: number
  tva?: number
}

export interface Invoice {
  id: number
  numero: string
  statut: 'brouillon' | 'envoyee' | 'annulee'
  paymentStatus: 'impayee' | 'partiellement_payee' | 'payee'
  customerId: number
  customer?: Customer
  siteId?: number | null
  sousTotal: number
  totalTaxes: number
  remiseGlobale: number
  totalHT: number
  totalTTC: number
  montantPaye: number
  solde: number
  soldeRestant: number
  dateEmission?: string | null
  dateEcheance?: string | null
  notes?: string | null
  createdAt: string
}

export interface DashboardData {
  periode: { from: string; to: string }
  commercial: {
    caJour: number; caMois: number; caAnnee: number
    nombreVentes: number; panierMoyen: number; nouveauxClients: number
    tauxConversionPct: number
    pipeline?: { nombreOpportunitesOuvertes: number; valeurTotale: number; valeurPonderee: number }
  }
  finance: {
    montantFacture: number; montantEncaisse: number
    creances: number; impayesCount: number; paiementsPartielsCount: number
    echeancesAVenir?: { count: number; montant: number }
  }
  stocks: {
    quantiteTotale: number; valeurTotale: number
    alertesCount: number; rupturesCount: number; mouvementsPeriode: number
  }
  fournisseurs?: {
    achatsPeriode: number; commandesEnCoursCount: number
    echeancesAVenir?: { count: number; montant: number }
  }
  parSite?: { site: string; ca: number; valeurStock?: number }[] | null
}

export interface FinancialHealthDetail {
  dimension: string
  poids: number
  note: number
  sousIndicateurs: Array<{ nom: string; valeurBrute: number | null; note: number }>
}

export interface FinancialHealthScore {
  score: number
  details: FinancialHealthDetail[]
  label: string
  pointsForts: string[]
  pointsAttention: string[]
}

export interface CreateQuotePayload {
  customerId: number
  siteId?: number
  lines: QuoteLine[]
}

export interface CreateInvoicePayload {
  customerId: number
  siteId?: number
  lines: QuoteLine[]
}

export interface PaymentPayload {
  montant: number
  moyen: 'especes' | 'virement' | 'cheque' | 'mobile_money' | 'autre'
  reference?: string
  notes?: string
}

export interface Supplier {
  id: number
  companyId: number
  nom: string
  telephone?: string | null
  email?: string | null
  adresse?: string | null
  ninea?: string | null
  conditionsPaiement?: string | null
  notes?: string | null
  statut: 'actif' | 'inactif'
  createdAt: string
}

export interface SupplierProduct {
  id: number
  prixAchat?: number | null
  referenceFournisseur?: string | null
  delaiLivraison?: number | null
  product?: { id: number; nom: string }
}

export interface SupplierWithProducts extends Supplier {
  produitsFournis?: SupplierProduct[]
}

export interface PurchaseOrder {
  id: number
  numero: string
  supplierId: number
  supplier?: { id: number; nom: string }
  statut: 'brouillon' | 'envoyee' | 'confirmee' | 'recue' | 'annulee'
  dateCommande: string
  dateEcheance?: string | null
  sousTotal: number
  totalTTC: number
  montantPaye: number
  soldeRestant: number
  createdAt: string
}

export interface SupplierStatement {
  supplier: { id: number; nom: string }
  totalAchats: number
  totalPaye: number
  soldeDu: number
  commandes: PurchaseOrder[]
}

export interface SuppliersParams extends PaginationParams { q?: string; statut?: string }
export interface Product {
  id: number
  companyId: number
  reference?: string | null
  nom: string
  type: 'produit' | 'service'
  categorie?: string | null
  prixUnitaire: number
  tauxTaxe: number
  unite?: string | null
  statut: 'actif' | 'inactif'
  disponible: boolean
}

export interface Site {
  id: number
  companyId: number
  nom: string
  adresse?: string | null
  statut: 'actif' | 'inactif'
  createdAt: string
}

export interface ProductParams extends PaginationParams { search?: string; type?: string; statut?: string }

export interface StockItem {
  id: number
  companyId: number
  productId: number
  siteId: number
  quantite: number
  seuilAlerte: number | null
  coutMoyenPondere: number
  valeurStock?: number
  product?: { id: number; nom: string; reference?: string | null; unite?: string | null }
  site?: { id: number; nom: string }
  updatedAt: string
}

export interface StockValuation {
  nombreReferences: number
  quantiteTotale: number
  valeurTotale: number
}

export interface StockMovement {
  id: number
  companyId: number
  productId: number
  siteId: number
  type: 'entree' | 'sortie' | 'ajustement'
  quantite: number
  motif?: string | null
  createdAt: string
}

export interface StockParams extends PaginationParams { siteId?: number; productId?: number }
export interface StockMovementParams extends PaginationParams { siteId?: number; productId?: number; type?: string }
export interface CreateMovementPayload {
  productId: number
  siteId: number
  type: 'entree' | 'sortie' | 'ajustement'
  quantite: number
  coutUnitaire?: number
  motif?: string
  forcerStockNegatif?: boolean
}

export interface PurchaseOrderParams extends PaginationParams { statut?: string; supplierId?: number }
export interface CreatePurchaseOrderPayload {
  supplierId: number
  siteId?: number
  dateEcheance?: string
  notes?: string
  remiseGlobale?: number
  lines: PurchaseOrderLine[]
}
export interface PurchaseOrderLine {
  productId?: number
  designation: string
  quantite: number
  prixUnitaire: number
  remisePct?: number
  tauxTaxe?: number
}
export interface PurchasePaymentPayload {
  montant: number
  moyen: 'especes' | 'virement' | 'cheque' | 'mobile_money' | 'autre'
  reference?: string
  notes?: string
}

export interface SalesOrder {
  id: number
  numero: string
  statut: 'brouillon' | 'confirmee' | 'en_preparation' | 'livree' | 'annulee'
  customerId: number
  customer?: Customer
  totalTTC: number
  createdAt: string
}

export interface Contact {
  id: number
  companyId: number
  customerId?: number | null
  supplierId?: number | null
  nom: string
  prenom?: string | null
  poste?: string | null
  telephone?: string | null
  email?: string | null
  createdAt: string
}

export interface PipelineStage {
  id: number
  companyId: number
  nom: string
  ordre: number
  probabiliteDefaut?: number
  estGagne: boolean
  estPerdu: boolean
  createdAt: string
}

export interface Opportunity {
  id: number
  companyId: number
  customerId: number
  stageId: number
  nom: string
  valeur: number
  probabilite: number
  statut: 'ouverte' | 'gagnee' | 'perdue'
  prochaineAction?: string | null
  dateProchaineAction?: string | null
  notes?: string | null
  dateCloture?: string | null
  customer?: { id: number; nom: string; statut: string }
  stage?: PipelineStage
  createdAt: string
}

export interface CreateOpportunityPayload {
  customerId: number
  stageId?: number
  nom: string
  valeur: number
  probabilite?: number
  prochaineAction?: string
  dateProchaineAction?: string
  notes?: string
}

export interface ForecastData {
  totalValeur: number
  totalPondere: number
  parStage: { stageId: number; nom: string; count: number; valeur: number; pondere: number }[]
}

export interface OpportunityParams extends PaginationParams {
  statut?: string
  stageId?: number
  customerId?: number
}

export interface InventairePayload {
  siteId: number
  lignes: { productId: number; quantite: number; motif?: string }[]
}

export interface CustomerParams extends PaginationParams { q?: string; statut?: string; segment?: string; search?: string }
export interface TaskParams extends PaginationParams { type?: string; statut?: string; assignedToUserId?: number; customerId?: number }
export interface QuoteParams extends PaginationParams { statut?: string }
export interface InvoiceParams extends PaginationParams { statut?: string }
export interface OrderParams extends PaginationParams { statut?: string; customerId?: number }
export interface CreateMemberPayload {
  nom: string
  prenom: string
  telephone: string
  password: string
  companyRole: string
  email?: string
}

export interface CreateOrderPayload {
  customerId: number
  siteId?: number
  lines: QuoteLine[]
  notes?: string
}

export interface Simulation {
  id: number
  companyId: number
  nom: string
  description?: string | null
  prixVente: number
  quantite: number
  prixEnvisage?: number
  quantitePrevue?: number
  archive: boolean
  createdAt: string
}

export interface SimulationCost {
  id: number
  simulationId: number
  categorie: string
  libelle: string
  montant: number
  type: 'fixe' | 'variable'
}

// ── Notifications ─────────────────────────────────────────────────────────────
export interface AppNotification {
  id: number
  userId: number
  type: string
  titre: string
  description: string
  referenceId?: number | null
  lu: boolean
  createdAt: string
}

export const notificationsApi = {
  list: () => api.get<AppNotification[]>('/notifications'),
  markRead: (id: number) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
}
