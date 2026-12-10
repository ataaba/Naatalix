import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { backofficeApi, type DexpayEvent } from '@/lib/adminApi'

const ACCENT = '#0d9488'
const BORDER = '#e9edf5'

function fmtDate(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const STATUT_BADGE: Record<string, { bg: string; color: string }> = {
  traite:   { bg: '#dcfce7', color: '#16a34a' },
  ignore:   { bg: '#fefce8', color: '#a16207' },
  anomalie: { bg: '#fef2f2', color: '#dc2626' },
}

export default function AdminIntegrationsPage() {
  const [page, setPage] = useState(1)
  const [statutFilter, setStatutFilter] = useState('')

  const dxEventsQ = useQuery({
    queryKey: ['integration-dx-events', page, statutFilter],
    queryFn: () => backofficeApi.listDexpayEvents({ page, statut: statutFilter || undefined }),
  })

  const totalPages = dxEventsQ.data?.totalPages ?? 1

  return (
    <>
      <style>{`
        .int-table { width:100%; border-collapse:collapse; }
        .int-table th { padding:9px 14px; text-align:left; font-size:11px; font-weight:600; color:#94a3b8; text-transform:uppercase; letter-spacing:.5px; border-bottom:1px solid ${BORDER}; background:#f8fafc; }
        .int-table td { padding:12px 14px; font-size:13px; color:#334155; border-bottom:1px solid ${BORDER}; vertical-align:middle; }
        .int-table tr:last-child td { border-bottom:none; }
        .int-table tbody tr:hover td { background:#f8fafc; }
        .int-sk { background:linear-gradient(90deg,#f1f5f9 25%,#e9edf5 50%,#f1f5f9 75%); background-size:200% 100%; animation:intsk 1.4s infinite; border-radius:4px; }
        @keyframes intsk { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
        .int-select { padding:7px 10px; border-radius:7px; border:1.5px solid ${BORDER}; font-size:13px; color:#334155; background:#fff; outline:none; cursor:pointer; }
      `}</style>

      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>Supervision intégrations</div>
        <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 2 }}>Événements DexPay (paiements d'abonnement)</div>
      </div>

      {/* Filter */}
      <div style={{ marginBottom: 16 }}>
        <select className="int-select" value={statutFilter} onChange={e => { setStatutFilter(e.target.value); setPage(1) }}>
          <option value="">Tous les statuts</option>
          <option value="traite">Traité</option>
          <option value="ignore">Ignoré</option>
          <option value="anomalie">Anomalie</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${BORDER}`, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto', scrollbarWidth: 'none' }}>
          <table className="int-table" style={{ minWidth: 700 }}>
            <thead>
              <tr><th>Event ID</th><th>Type</th><th>Entreprise</th><th>Statut</th><th>Message</th><th>Date</th></tr>
            </thead>
            <tbody>
              {dxEventsQ.isLoading
                ? Array.from({ length: 5 }).map((_, i) => <SkRow key={i} cols={6} />)
                : !dxEventsQ.data?.data?.length
                  ? <EmptyRow cols={6} />
                  : dxEventsQ.data.data.map((e: DexpayEvent) => (
                      <tr key={e.id}>
                        <td><span style={{ fontFamily: 'monospace', fontSize: 11, color: '#64748b' }}>{e.eventId.slice(0, 16)}…</span></td>
                        <td><span style={{ fontFamily: 'monospace', fontSize: 12 }}>{e.type}</span></td>
                        <td style={{ color: '#64748b' }}>{e.companyId ?? '—'}</td>
                        <td>
                          {(() => {
                            const s = STATUT_BADGE[e.statut] ?? { bg: '#f1f5f9', color: '#475569' }
                            const labels: Record<string, string> = { traite: 'Traité', ignore: 'Ignoré', anomalie: 'Anomalie' }
                            return <span style={{ padding: '2px 9px', borderRadius: 20, background: s.bg, color: s.color, fontSize: 11, fontWeight: 600 }}>{labels[e.statut] ?? e.statut}</span>
                          })()}
                        </td>
                        <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#64748b' }} title={e.message}>{e.message}</td>
                        <td style={{ color: '#64748b', whiteSpace: 'nowrap' }}>{fmtDate(e.createdAt)}</td>
                      </tr>
                    ))
              }
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
            style={{ padding: '5px 12px', borderRadius: 6, border: `1px solid ${BORDER}`, background: '#fff', fontSize: 13, cursor: page === 1 ? 'not-allowed' : 'pointer', color: page === 1 ? '#94a3b8' : '#334155' }}>
            Précédent
          </button>
          <span style={{ fontSize: 13, color: '#64748b' }}>Page {page} / {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
            style={{ padding: '5px 12px', borderRadius: 6, border: `1px solid ${BORDER}`, background: '#fff', fontSize: 13, cursor: page === totalPages ? 'not-allowed' : 'pointer', color: page === totalPages ? '#94a3b8' : '#334155' }}>
            Suivant
          </button>
        </div>
      )}
    </>
  )
}

function SkRow({ cols }: { cols: number }) {
  return (
    <tr>{Array.from({ length: cols }).map((_, i) => (
      <td key={i}><div className="int-sk" style={{ height: 13, width: i === 0 ? '80%' : '55%' }} /></td>
    ))}</tr>
  )
}

function EmptyRow({ cols }: { cols: number }) {
  return (
    <tr><td colSpan={cols} style={{ textAlign: 'center', color: '#94a3b8', padding: '40px 0' }}>Aucun enregistrement</td></tr>
  )
}
