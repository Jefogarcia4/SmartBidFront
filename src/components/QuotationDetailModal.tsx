import { useEffect, useState } from 'react';
import { FileDown, Sparkles, X } from 'lucide-react';
import { quotationsApi } from '../api/services';
import { QUOTATION_STATUSES } from '../types/api';
import type { QuotationDto } from '../types/api';
import { money } from '../utils/format';
import { descargarWordEstandar } from '../utils/download';

/** Clase del badge de cada estado. Compartida con las listas de cotizaciones. */
export const STATUS_CLASS: Record<string, string> = {
  Borrador: 'draft',
  'En Revision': 'review',
  'En Revisión': 'review',
  Enviada: 'sent',
  Aceptada: 'accepted',
  Rechazada: 'rejected',
  Expirada: 'expired',
};

interface QuotationDetailModalProps {
  quotationId: number;
  onClose: () => void;
  /** Abre el chat del SOW; vive en la pantalla que llama porque también se abre desde su lista. */
  onOpenSow: (number: string, clientName: string) => void;
  notify: (text: string, error?: boolean) => void;
  /** Después de cambiar el estado, para que la lista de fondo lo refleje. */
  onChanged?: () => void;
}

/**
 * Detalle de una cotización: ítems, totales, documento y cambio de estado. Lo usan "Mis
 * cotizaciones" y, en Administración, las cotizaciones de cada usuario.
 */
export function QuotationDetailModal({ quotationId, onClose, onOpenSow, notify, onChanged }: QuotationDetailModalProps) {
  const [detail, setDetail] = useState<QuotationDto | null>(null);
  const [newStatus, setNewStatus] = useState<number | ''>('');
  const [statusNote, setStatusNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [docLoading, setDocLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    quotationsApi
      .get(quotationId)
      .then((q) => {
        if (!cancelled) setDetail(q);
      })
      .catch(() => {
        if (cancelled) return;
        notify('Error cargando el detalle', true);
        onClose();
      });
    return () => {
      cancelled = true;
    };
    // Solo al abrir otra cotización: notify y onClose cambian de identidad en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotationId]);

  async function changeStatus() {
    if (!detail || newStatus === '') return;
    setSaving(true);
    try {
      const updated = await quotationsApi.changeStatus(detail.quotationId, {
        statusId: newStatus,
        note: statusNote || null,
      });
      setDetail(updated);
      setNewStatus('');
      setStatusNote('');
      notify(`Estado actualizado a ${updated.statusName}`);
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error cambiando el estado', true);
    } finally {
      setSaving(false);
    }
  }

  async function generateDocument() {
    if (!detail) return;
    setDocLoading(true);
    const ok = await descargarWordEstandar(detail.quotationId, detail.number);
    setDocLoading(false);
    notify(ok ? 'Documento Word generado' : 'Error generando el documento', !ok);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="modal-header">
          {detail ? `${detail.number} — ${detail.clientName}` : 'Cargando cotización…'}
          <button className="modal-close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        {!detail ? (
          <div className="modal-body">
            <div className="spinner" />
          </div>
        ) : (
          <div className="modal-body">
            <div className="modal-summary">
              <span>
                Estado:{' '}
                <span className={`status-badge ${STATUS_CLASS[detail.statusName] ?? 'draft'}`}>
                  {detail.statusName}
                </span>
              </span>
              <span className="muted">
                {detail.creationDate} → {detail.validityDate}
              </span>
            </div>

            <table className="product-table">
              <thead>
                <tr>
                  <th>Ítem</th>
                  <th style={{ textAlign: 'center' }}>Cant.</th>
                  <th style={{ textAlign: 'right' }}>Precio COP</th>
                  <th style={{ textAlign: 'right' }}>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((i) => (
                  <tr key={i.quotationItemId}>
                    <td>
                      <span style={{ paddingLeft: i.isAddOn && i.parentItemId ? 18 : 0 }}>
                        {i.isAddOn && i.parentItemId ? '↳ ' : ''}
                        <strong>{i.productCode}</strong> {i.productName}
                        {i.isAddOn && <span className="badge-addon"> Add-on</span>}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>{i.quantity}</td>
                    <td className="cell-cost">{money(i.unitPriceCOP)}</td>
                    <td className="cell-cost">
                      <span className="cost-total">{money(i.lineSubtotalCOP)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="modal-summary">
              <span>
                Subtotal {money(detail.subtotalCOP)} · Desc. {detail.discountPercent}% (−
                {money(detail.discountAmountCOP)})
              </span>
              <strong>{money(detail.totalCOP)}</strong>
            </div>

            <div className="panel-title" style={{ padding: '4px 0 0' }}>
              Documento de cotización
            </div>
            <div className="admin-toolbar">
              <button className="btn-add" onClick={() => onOpenSow(detail.number, detail.clientName)}>
                <Sparkles size={14} /> Generar SOW con IA
              </button>
              <button className="btn-secondary" disabled={docLoading} onClick={() => void generateDocument()}>
                <FileDown size={14} /> {docLoading ? 'Generando…' : 'Word estándar (Borrador)'}
              </button>
            </div>
            <span className="muted" style={{ fontSize: 12 }}>
              Con IA: el asistente lee la cotización por el MCP y redacta el alcance conversando
              con vos. Word estándar (Borrador): descarga directa con la plantilla del sistema.
            </span>

            <div className="panel-title" style={{ padding: '4px 0 0' }}>
              Cambiar estado
            </div>
            <div className="admin-toolbar">
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value === '' ? '' : Number(e.target.value))}
              >
                <option value="">Nuevo estado…</option>
                {QUOTATION_STATUSES.filter((s) => s.id !== detail.statusId).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="Nota (opcional)"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                style={{ flex: 1 }}
              />
              <button className="btn-add" disabled={saving || newStatus === ''} onClick={() => void changeStatus()}>
                {saving ? 'Guardando…' : 'Aplicar'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
