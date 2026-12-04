import { useEffect, useMemo, useState } from 'react';
import { FileText, RefreshCw, Search, X } from 'lucide-react';
import { adminUsersApi, quotationsApi } from '../../api/services';
import type { QuotationListItemDto, RoleCode, UserAdminDto } from '../../types/api';
import { useAuth } from '../../context/AuthContext';
import { Pagination, usePagination } from '../../components/Pagination';
import { QuotationDetailModal, STATUS_CLASS } from '../../components/QuotationDetailModal';
import { SowChatModal } from '../../components/SowChatModal';
import { money } from '../../utils/format';

interface Props {
  notify: (text: string, error?: boolean) => void;
}

/** Los tres roles de SmartBid, con el nombre que entiende el negocio. */
const ROLES: { code: RoleCode; label: string }[] = [
  { code: 'ADMIN', label: 'Administrador' },
  { code: 'SALES', label: 'Comercial' },
  { code: 'VIEWER', label: 'Lector' },
];
const roleLabel = (code: string) => ROLES.find((r) => r.code === code)?.label ?? code;

/** Para buscar sin que importen mayúsculas ni tildes. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '—');

/**
 * Usuarios de SmartBid: quiénes son, con qué rol entran y qué han cotizado. El rol se cambia
 * aquí mismo; el usuario lo ve al recargar la página, porque el API lo lee de la base en cada
 * petición.
 */
export function UsersAdmin({ notify }: Props) {
  const { user } = useAuth();
  const myId = Number(user?.userId);
  const [users, setUsers] = useState<UserAdminDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleCode | ''>('');
  const [changing, setChanging] = useState<number | null>(null);
  const [quotesOf, setQuotesOf] = useState<UserAdminDto | null>(null);

  async function load() {
    setLoading(true);
    try {
      setUsers(await adminUsersApi.list());
    } catch {
      notify('Error cargando los usuarios', true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = fold(search.trim());
    return users.filter(
      (u) =>
        (roleFilter === '' || u.roleCode === roleFilter) &&
        (q === '' || fold(u.fullName).includes(q) || fold(u.email).includes(q)),
    );
  }, [users, search, roleFilter]);
  const pager = usePagination(filtered, 15);

  async function changeRole(u: UserAdminDto, role: RoleCode) {
    if (role === u.roleCode) return;
    if (!window.confirm(`¿Cambiar el rol de ${u.fullName} de ${roleLabel(u.roleCode)} a ${roleLabel(role)}?`)) return;
    setChanging(u.userId);
    try {
      const updated = await adminUsersApi.changeRole(u.userId, role);
      setUsers((prev) => prev.map((x) => (x.userId === updated.userId ? updated : x)));
      notify(`${updated.fullName} ahora es ${roleLabel(updated.roleCode)}. Lo verá al recargar la página.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo cambiar el rol', true);
    } finally {
      setChanging(null);
    }
  }

  return (
    <>
      <div className="admin-toolbar">
        <div className="field" style={{ position: 'relative', flex: 1, maxWidth: 360 }}>
          <input
            placeholder="Buscar por nombre o correo…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '100%', paddingLeft: 30 }}
          />
          <Search size={14} className="muted" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as RoleCode | '')}>
          <option value="">Todos los roles</option>
          {ROLES.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
        <button className="icon-btn" title="Recargar" onClick={() => void load()}>
          <RefreshCw size={14} />
        </button>
        <div className="toolbar-spacer" />
        <span className="muted">
          {filtered.length} usuario{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="catalog-card">
        {loading ? (
          <div className="spinner" />
        ) : filtered.length === 0 ? (
          <div className="empty-state">No hay usuarios que coincidan con el filtro.</div>
        ) : (
          <table className="product-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Acceso</th>
                <th>Último ingreso</th>
                <th style={{ textAlign: 'right' }}>Cotizaciones</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pager.pageItems.map((u) => {
                const isMe = u.userId === myId;
                return (
                  <tr key={u.userId} style={u.isActive ? undefined : { opacity: 0.55 }}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {u.fullName} {isMe && <span className="muted">(vos)</span>}
                      </div>
                      <small className="muted">{u.email}</small>
                    </td>
                    <td>
                      <select
                        className="role-select"
                        data-role={u.roleCode}
                        value={u.roleCode}
                        disabled={isMe || changing === u.userId}
                        title={isMe ? 'No podés cambiar tu propio rol' : 'Cambiar el rol'}
                        onChange={(e) => void changeRole(u, e.target.value as RoleCode)}
                      >
                        {ROLES.map((r) => (
                          <option key={r.code} value={r.code}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{u.isActive ? 'Activo' : 'Inactivo'}</td>
                    <td className="muted">{u.authProvider === 'Local' ? 'Usuario y contraseña' : 'Office 365'}</td>
                    <td className="muted">{day(u.lastLoginAt)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <strong>{u.quotations}</strong>
                      {u.lastQuotationDate && (
                        <small className="muted" style={{ display: 'block' }}>
                          última {u.lastQuotationDate}
                        </small>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn-row" disabled={u.quotations === 0} onClick={() => setQuotesOf(u)}>
                        <FileText size={13} /> Ver
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {!loading && <Pagination pager={pager} />}
      </div>

      {quotesOf && <UserQuotationsModal user={quotesOf} notify={notify} onClose={() => setQuotesOf(null)} />}
    </>
  );
}

/** Cotizaciones de un usuario, y desde ahí el mismo detalle que ve el comercial. */
function UserQuotationsModal({
  user,
  notify,
  onClose,
}: {
  user: UserAdminDto;
  notify: Props['notify'];
  onClose: () => void;
}) {
  const [quotations, setQuotations] = useState<QuotationListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [sowChat, setSowChat] = useState<{ number: string; clientName: string } | null>(null);
  const pager = usePagination(quotations, 10);

  async function load() {
    try {
      setQuotations(await quotationsApi.search({ userId: user.userId }));
    } catch {
      notify('Error cargando las cotizaciones', true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.userId]);

  return (
    <>
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 820 }}>
          <div className="modal-header">
            Cotizaciones de {user.fullName}
            <button className="modal-close" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
          <div className="modal-body">
            {loading ? (
              <div className="spinner" />
            ) : quotations.length === 0 ? (
              <div className="empty-state">Este usuario no tiene cotizaciones.</div>
            ) : (
              <>
                <table className="product-table">
                  <thead>
                    <tr>
                      <th>Número</th>
                      <th>Cliente</th>
                      <th>Estado</th>
                      <th style={{ textAlign: 'right' }}>Total COP</th>
                      <th>Creada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pager.pageItems.map((q) => (
                      <tr key={q.quotationId} style={{ cursor: 'pointer' }} onClick={() => setDetailId(q.quotationId)}>
                        <td className="cell-id">{q.number}</td>
                        <td style={{ fontWeight: 600 }}>{q.clientName}</td>
                        <td>
                          <span className={`status-badge ${STATUS_CLASS[q.statusName] ?? 'draft'}`}>{q.statusName}</span>
                        </td>
                        <td className="cell-cost">
                          <span className="cost-total">{money(q.totalCOP)}</span>
                        </td>
                        <td className="muted">{q.creationDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pagination pager={pager} />
              </>
            )}
          </div>
        </div>
      </div>

      {detailId != null && (
        <QuotationDetailModal
          quotationId={detailId}
          onClose={() => setDetailId(null)}
          onOpenSow={(number, clientName) => setSowChat({ number, clientName })}
          notify={notify}
          onChanged={() => void load()}
        />
      )}

      {sowChat && (
        <SowChatModal quotationNumber={sowChat.number} clientName={sowChat.clientName} onClose={() => setSowChat(null)} />
      )}
    </>
  );
}
