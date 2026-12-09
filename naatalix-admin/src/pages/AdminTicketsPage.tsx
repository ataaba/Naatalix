import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { backofficeApi } from '@/lib/adminApi'

interface Ticket {
  id: number
  companyId: number
  sujet: string
  categorie: string
  priorite: 'basse' | 'normale' | 'haute' | 'critique'
  statut: 'ouvert' | 'en_cours' | 'en_attente_client' | 'resolu' | 'ferme'
  assignedStaffId: number | null
  createdAt: string
  updatedAt: string
  company?: { id: number; nom: string }
}

interface TicketMessage {
  id: number
  authorType: 'staff' | 'company_user'
  message: string
  interne: boolean
  createdAt: string
}

interface TicketDetail extends Ticket {
  messages: TicketMessage[]
}

const STATUT_LABEL: Record<string, string> = {
  ouvert: 'Ouvert', en_cours: 'En cours', en_attente_client: 'Attente client', resolu: 'Résolu', ferme: 'Fermé',
}
const STATUT_COLOR: Record<string, { bg: string; color: string }> = {
  ouvert:            { bg: '#fef3c7', color: '#92400e' },
  en_cours:          { bg: '#dbeafe', color: '#1e40af' },
  en_attente_client: { bg: '#ede9fe', color: '#5b21b6' },
  resolu:            { bg: '#d1fae5', color: '#065f46' },
  ferme:             { bg: '#f1f5f9', color: '#475569' },
}
const PRIORITE_COLOR: Record<string, { bg: string; color: string }> = {
  basse:    { bg: '#f1f5f9', color: '#64748b' },
  normale:  { bg: '#dbeafe', color: '#1e40af' },
  haute:    { bg: '#fef3c7', color: '#92400e' },
  critique: { bg: '#fee2e2', color: '#991b1b' },
}

function Badge({ label, style }: { label: string; style: { bg: string; color: string } }) {
  return (
    <span style={{ background: style.bg, color: style.color, padding: '2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
      {label}
    </span>
  )
}

export default function AdminTicketsPage() {
  const qc = useQueryClient()
  const [statutFilter, setStatutFilter] = useState('')
  const [prioriteFilter, setPrioriteFilter] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Ticket | null>(null)
  const [reply, setReply] = useState('')
  const [interne, setInterne] = useState(false)
  const [newStatut, setNewStatut] = useState('')
  const [replyErr, setReplyErr] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['admin-tickets', statutFilter, prioriteFilter, page],
    queryFn: () => backofficeApi.listTickets({ statut: statutFilter || undefined, priorite: prioriteFilter || undefined, page }),
  })

  const tickets = (data?.data ?? []) as Ticket[]
  const totalPages = data?.totalPages ?? 1

  const detailQ = useQuery<TicketDetail>({
    queryKey: ['admin-ticket', selected?.id],
    queryFn: () => backofficeApi.getTicket(selected!.id),
    enabled: !!selected,
  })

  const replyMut = useMutation({
    mutationFn: ({ id, message, interne }: { id: number; message: string; interne: boolean }) =>
      backofficeApi.replyTicket(id, { message, interne }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-ticket', selected?.id] })
      setReply(''); setReplyErr('')
    },
    onError: (e: any) => setReplyErr(e?.response?.data?.error || 'Erreur'),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, statut }: { id: number; statut: string }) => backofficeApi.updateTicket(id, { statut }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-tickets'] })
      qc.invalidateQueries({ queryKey: ['admin-ticket', selected?.id] })
      setNewStatut('')
    },
  })

  function openTicket(t: Ticket) {
    setSelected(t); setReply(''); setInterne(false); setNewStatut(''); setReplyErr('')
  }

  const detail = detailQ.data

  return (
    <>
      <style>{`
        .tk-header { display:flex; align-items:center; justify-content:space-between; margin-bottom:20px; flex-wrap:wrap; gap:12px; }
        .tk-title { font-size:22px; font-weight:700; color:#0f172a; margin:0; }
        .tk-filters { display:flex; gap:10px; flex-wrap:wrap; }
        .tk-select { padding:7px 12px; border:1.5px solid #e9edf5; border-radius:8px; font-size:13px; color:#334155; background:#fff; cursor:pointer; }
        .tk-table-wrap { background:#fff; border:1px solid #e9edf5; border-radius:12px; overflow:hidden; }
        .tk-table { width:100%; border-collapse:collapse; }
        .tk-table th { padding:11px 16px; text-align:left; font-size:11px; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:.5px; background:#f8fafc; border-bottom:1px solid #e9edf5; }
        .tk-table td { padding:13px 16px; font-size:13px; color:#334155; border-bottom:1px solid #f1f5f9; vertical-align:middle; }
        .tk-table tr:last-child td { border-bottom:none; }
        .tk-table tbody tr:hover { background:#fafbfc; cursor:pointer; }
        .tk-sujet { font-weight:600; color:#0f172a; max-width:240px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .tk-cat { font-size:12px; color:#64748b; }
        .tk-company { font-size:12px; color:#0d9488; font-weight:500; }
        .tk-date { font-size:12px; color:#94a3b8; white-space:nowrap; }
        .tk-pagination { display:flex; align-items:center; justify-content:center; gap:12px; padding:16px; }
        .tk-pag-btn { padding:6px 14px; border:1.5px solid #e9edf5; border-radius:7px; background:#fff; cursor:pointer; font-size:13px; color:#334155; }
        .tk-pag-btn:disabled { opacity:.4; cursor:not-allowed; }
        .tk-pag-info { font-size:13px; color:#64748b; }
        .tk-empty { text-align:center; padding:60px 20px; color:#94a3b8; }
        .tk-skeleton { height:52px; background:#f1f5f9; border-bottom:1px solid #e9edf5; }

        /* Detail panel */
        .tk-panel-backdrop { position:fixed; inset:0; background:rgba(0,0,0,.4); z-index:200; display:flex; align-items:flex-start; justify-content:flex-end; }
        .tk-panel { background:#fff; width:min(560px,100vw); height:100vh; overflow-y:auto; display:flex; flex-direction:column; box-shadow:-4px 0 32px rgba(0,0,0,.12); }
        .tk-panel-head { padding:20px 24px; border-bottom:1px solid #e9edf5; display:flex; align-items:flex-start; justify-content:space-between; gap:12px; position:sticky; top:0; background:#fff; z-index:1; }
        .tk-panel-sujet { font-size:16px; font-weight:700; color:#0f172a; flex:1; }
        .tk-panel-close { background:none; border:none; cursor:pointer; color:#94a3b8; padding:4px; border-radius:6px; }
        .tk-panel-close:hover { background:#f1f5f9; color:#334155; }
        .tk-panel-meta { padding:12px 24px; display:flex; gap:8px; flex-wrap:wrap; border-bottom:1px solid #e9edf5; }
        .tk-panel-company { font-size:12px; color:#0d9488; font-weight:600; background:#f0fdfa; padding:3px 10px; border-radius:20px; }
        .tk-panel-actions { padding:12px 24px; border-bottom:1px solid #e9edf5; display:flex; align-items:center; gap:10px; }
        .tk-action-select { padding:7px 10px; border:1.5px solid #e9edf5; border-radius:7px; font-size:13px; color:#334155; }
        .tk-action-btn { padding:7px 14px; background:#0d9488; color:#fff; border:none; border-radius:7px; font-size:13px; font-weight:600; cursor:pointer; }
        .tk-action-btn:hover { background:#0a7c72; }
        .tk-messages { flex:1; padding:16px 24px; display:flex; flex-direction:column; gap:12px; }
        .tk-msg { padding:12px 14px; border-radius:10px; max-width:85%; }
        .tk-msg-staff { align-self:flex-end; background:#0d9488; color:#fff; }
        .tk-msg-staff .tk-msg-time { color:rgba(255,255,255,.7); }
        .tk-msg-user { align-self:flex-start; background:#f8fafc; border:1px solid #e9edf5; color:#334155; }
        .tk-msg-interne { align-self:flex-end; background:#fef9c3; border:1px solid #fde047; color:#713f12; }
        .tk-msg-text { font-size:13px; line-height:1.5; margin-bottom:4px; }
        .tk-msg-time { font-size:11px; }
        .tk-msg-interne-tag { font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:.5px; color:#a16207; margin-bottom:4px; }
        .tk-reply-area { padding:16px 24px; border-top:1px solid #e9edf5; }
        .tk-reply-textarea { width:100%; padding:10px 12px; border:1.5px solid #e9edf5; border-radius:8px; font-size:14px; resize:vertical; min-height:80px; box-sizing:border-box; }
        .tk-reply-textarea:focus { border-color:#0d9488; outline:none; }
        .tk-reply-opts { display:flex; align-items:center; justify-content:space-between; margin-top:8px; }
        .tk-interne-row { display:flex; align-items:center; gap:6px; font-size:13px; color:#64748b; }
        .tk-send-btn { padding:8px 18px; background:#0d9488; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:600; cursor:pointer; }
        .tk-send-btn:disabled { opacity:.5; cursor:not-allowed; }
        .tk-reply-err { color:#ef4444; font-size:12px; margin-top:4px; }
        @media(max-width:768px) {
          .tk-panel { width:100vw; }
          .tk-table th:nth-child(3),.tk-table td:nth-child(3) { display:none; }
        }
      `}</style>

      <div className="tk-header">
        <h1 className="tk-title">Tickets support</h1>
        <div className="tk-filters">
          <select className="tk-select" value={statutFilter} onChange={e => { setStatutFilter(e.target.value); setPage(1) }}>
            <option value="">Tous statuts</option>
            <option value="ouvert">Ouvert</option>
            <option value="en_cours">En cours</option>
            <option value="en_attente_client">Attente client</option>
            <option value="resolu">Résolu</option>
            <option value="ferme">Fermé</option>
          </select>
          <select className="tk-select" value={prioriteFilter} onChange={e => { setPrioriteFilter(e.target.value); setPage(1) }}>
            <option value="">Toutes priorités</option>
            <option value="critique">Critique</option>
            <option value="haute">Haute</option>
            <option value="normale">Normale</option>
            <option value="basse">Basse</option>
          </select>
        </div>
      </div>

      <div className="tk-table-wrap">
        <table className="tk-table">
          <thead>
            <tr>
              <th>Sujet</th>
              <th>Statut</th>
              <th>Priorité</th>
              <th>Entreprise</th>
              <th>Dernière màj</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && [0,1,2,3,4].map(i => (
              <tr key={i}><td colSpan={5}><div className="tk-skeleton" /></td></tr>
            ))}
            {!isLoading && tickets.length === 0 && (
              <tr><td colSpan={5}><div className="tk-empty">Aucun ticket trouvé</div></td></tr>
            )}
            {tickets.map(t => (
              <tr key={t.id} onClick={() => openTicket(t)}>
                <td>
                  <div className="tk-sujet">{t.sujet}</div>
                  <div className="tk-cat">{t.categorie}</div>
                </td>
                <td><Badge label={STATUT_LABEL[t.statut] ?? t.statut} style={STATUT_COLOR[t.statut] ?? { bg: '#f1f5f9', color: '#475569' }} /></td>
                <td><Badge label={t.priorite} style={PRIORITE_COLOR[t.priorite] ?? { bg: '#f1f5f9', color: '#475569' }} /></td>
                <td><span className="tk-company">{t.company?.nom ?? `Ent. #${t.companyId}`}</span></td>
                <td><span className="tk-date">{new Date(t.updatedAt).toLocaleDateString('fr-FR')}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className="tk-pagination">
            <button className="tk-pag-btn" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Précédent</button>
            <span className="tk-pag-info">Page {page} / {totalPages}</span>
            <button className="tk-pag-btn" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Suivant</button>
          </div>
        )}
      </div>

      {selected && (
        <div className="tk-panel-backdrop" onClick={e => { if (e.target === e.currentTarget) setSelected(null) }}>
          <div className="tk-panel">
            <div className="tk-panel-head">
              <div className="tk-panel-sujet">{detail?.sujet ?? selected.sujet}</div>
              <button className="tk-panel-close" onClick={() => setSelected(null)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="tk-panel-meta">
              {detail?.company && <span className="tk-panel-company">{detail.company.nom}</span>}
              <Badge label={STATUT_LABEL[selected.statut] ?? selected.statut} style={STATUT_COLOR[selected.statut] ?? { bg: '#f1f5f9', color: '#475569' }} />
              <Badge label={selected.priorite} style={PRIORITE_COLOR[selected.priorite] ?? { bg: '#f1f5f9', color: '#475569' }} />
              <span style={{ fontSize: 12, color: '#94a3b8' }}>#{selected.id} · {selected.categorie}</span>
            </div>
            <div className="tk-panel-actions">
              <select className="tk-action-select" value={newStatut} onChange={e => setNewStatut(e.target.value)}>
                <option value="">Changer statut…</option>
                <option value="en_cours">En cours</option>
                <option value="en_attente_client">Attente client</option>
                <option value="resolu">Résolu</option>
                <option value="ferme">Fermé</option>
              </select>
              {newStatut && (
                <button className="tk-action-btn" onClick={() => updateMut.mutate({ id: selected.id, statut: newStatut })}>
                  Appliquer
                </button>
              )}
            </div>
            <div className="tk-messages">
              {detailQ.isLoading && <div style={{ color: '#94a3b8', fontSize: 14 }}>Chargement…</div>}
              {detail?.messages.map(m => {
                const isInterne = m.interne
                const isStaff = m.authorType === 'staff'
                const cls = isInterne ? 'tk-msg tk-msg-interne' : isStaff ? 'tk-msg tk-msg-staff' : 'tk-msg tk-msg-user'
                return (
                  <div key={m.id} className={cls}>
                    {isInterne && <div className="tk-msg-interne-tag">Note interne</div>}
                    <div className="tk-msg-text">{m.message}</div>
                    <div className="tk-msg-time">{isStaff ? 'Staff' : 'Client'} · {new Date(m.createdAt).toLocaleString('fr-FR', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' })}</div>
                  </div>
                )
              })}
              {detail?.messages.length === 0 && (
                <div style={{ color: '#94a3b8', fontSize: 13 }}>Aucun message pour ce ticket.</div>
              )}
            </div>
            <div className="tk-reply-area">
              <textarea
                className="tk-reply-textarea"
                placeholder="Répondre au ticket…"
                value={reply}
                onChange={e => setReply(e.target.value)}
              />
              {replyErr && <div className="tk-reply-err">{replyErr}</div>}
              <div className="tk-reply-opts">
                <label className="tk-interne-row">
                  <input type="checkbox" checked={interne} onChange={e => setInterne(e.target.checked)} />
                  Note interne (non visible au client)
                </label>
                <button
                  className="tk-send-btn"
                  disabled={!reply.trim() || replyMut.isPending}
                  onClick={() => replyMut.mutate({ id: selected.id, message: reply, interne })}
                >
                  {replyMut.isPending ? 'Envoi…' : 'Envoyer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
