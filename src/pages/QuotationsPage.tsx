import { useEffect, useState } from 'react';
import { ArrowLeft, FileText, LogOut, RefreshCw, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Brand } from '../components/Brand';
import { AppFooter } from '../components/AppFooter';
import { quotationsApi } from '../api/services';
import { QUOTATION_STATUSES } from '../types/api';
import type { QuotationListItemDto } from '../types/api';
import { Pagination, usePagination } from '../components/Pagination';
import { SowChatModal } from '../components/SowChatModal';
import { QuotationDetailModal, STATUS_CLASS } from '../components/QuotationDetailModal';
import { money } from '../utils/format';

interface QuotationsPageProps {
  onBack: () => void;
}

export function QuotationsPage({ onBack }: QuotationsPageProps) {
  const { user, logout } = useAuth();
  const [quotations, setQuotations] = useState<QuotationListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusId, setStatusId] = useState<number | ''>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  // Cotización cuyo chat de SOW está abierto (número + cliente, que es lo único que necesita).
  const [sowChat, setSowChat] = useState<{ number: string; clientName: string } | null>(null);
  const pager = usePagination(quotations, 10);

  const notify = (text: string, error?: boolean) => setToast({ text, error });

  /** Abre el chat del SOW de una cotización. */
  function openSow(number: string, clientName: string) {
    setSowChat({ number, clientName });
  }

  async function load() {
    if (!user) return;
    setLoading(true);
    try {
      setQuotations(
        await quotationsApi.search({
          userId: Number(user.userId),
          statusId: statusId === '' ? undefined : statusId,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        }),
      );
    } catch {
      notify('Error cargando cotizaciones', true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusId, fromDate, toDate]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const initials = (user?.fullName ?? '?')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="app-shell">
      <header className="topbar">
        <Brand />
        <span className="families-label">MIS COTIZACIONES</span>
        <div className="family-tabs" />
        <button className="family-tab" onClick={onBack}>
          <ArrowLeft size={15} /> Catálogo
        </button>
        {user && (
          <div className="user-chip">
            <div className="user-avatar">{initials}</div>
            <div>
              {user.fullName}
              <small>{user.role}</small>
            </div>
            <button className="logout-btn" title="Cerrar sesión" onClick={logout}>
              <LogOut size={16} />
            </button>
          </div>
        )}
      </header>

      <div className="admin-body">
        <div className="admin-toolbar">
          <select
            value={statusId}
            onChange={(e) => setStatusId(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">Todos los estados</option>
            {QUOTATION_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <span className="muted">a</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <button className="icon-btn" title="Recargar" onClick={() => void load()}>
            <RefreshCw size={14} />
          </button>
          <div className="toolbar-spacer" />
          <span className="muted">
            {quotations.length} cotización{quotations.length !== 1 ? 'es' : ''}
          </span>
        </div>

        <div className="catalog-card">
          {loading ? (
            <div className="spinner" />
          ) : quotations.length === 0 ? (
            <div className="empty-state">
              <div className="icon">
                <FileText size={36} />
              </div>
              Aún no tienes cotizaciones — créalas desde el catálogo
            </div>
          ) : (
            <table className="product-table">
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Desc. %</th>
                  <th style={{ textAlign: 'right' }}>Total COP</th>
                  <th>Creada</th>
                  <th>Válida hasta</th>
                  <th style={{ textAlign: 'center' }}>SOW</th>
                </tr>
              </thead>
              <tbody>
                {pager.pageItems.map((q) => (
                  <tr
                    key={q.quotationId}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setDetailId(q.quotationId)}
                  >
                    <td className="cell-id">{q.number}</td>
                    <td style={{ fontWeight: 600 }}>{q.clientName}</td>
                    <td>
                      <span className={`status-badge ${STATUS_CLASS[q.statusName] ?? 'draft'}`}>
                        {q.statusName}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>{q.discountPercent}%</td>
                    <td className="cell-cost">
                      <span className="cost-total">{money(q.totalCOP)}</span>
                    </td>
                    <td className="muted">{q.creationDate}</td>
                    <td className="muted">{q.validityDate}</td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        className="ai-btn"
                        title={`Generar el SOW de ${q.number} con IA`}
                        // La fila abre el detalle: hay que frenar la propagación del clic.
                        onClick={(e) => {
                          e.stopPropagation();
                          openSow(q.number, q.clientName);
                        }}
                      >
                        <Sparkles size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!loading && <Pagination pager={pager} />}
        </div>
      </div>

      <AppFooter />

      {/* --- Detalle de cotización --- */}
      {detailId != null && (
        <QuotationDetailModal
          quotationId={detailId}
          onClose={() => setDetailId(null)}
          onOpenSow={openSow}
          notify={notify}
          onChanged={() => void load()}
        />
      )}

      {sowChat && (
        <SowChatModal
          quotationNumber={sowChat.number}
          clientName={sowChat.clientName}
          onClose={() => setSowChat(null)}
        />
      )}

      {toast && <div className={`toast ${toast.error ? 'error' : ''}`}>{toast.text}</div>}
    </div>
  );
}
