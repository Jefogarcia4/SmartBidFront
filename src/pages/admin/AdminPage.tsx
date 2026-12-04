import { useEffect, useState } from 'react';
import { Package, FolderTree, TrendingUp, Building2, Upload, UserCog, ArrowLeft, ShieldAlert, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Brand } from '../../components/Brand';
import { AppFooter } from '../../components/AppFooter';
import { ProductsAdmin } from './ProductsAdmin';
import { CategoriesAdmin } from './CategoriesAdmin';
import { TrmAdmin } from './TrmAdmin';
import { ClientsAdmin } from './ClientsAdmin';
import { BulkImport } from './BulkImport';
import { UsersAdmin } from './UsersAdmin';

type AdminTab = 'products' | 'categories' | 'trm' | 'clients' | 'users' | 'import';

interface AdminSection {
  id: AdminTab;
  label: string;
  icon: typeof Package;
  /** Una línea bajo el título: qué se administra en esta sección. */
  description: string;
}

/** Menú lateral, agrupado por tema. El orden de los grupos es el de uso más frecuente. */
const GROUPS: { title: string; items: AdminSection[] }[] = [
  {
    title: 'Catálogo',
    items: [
      { id: 'products', label: 'Productos y Add-ons', icon: Package, description: 'Paquetes del catálogo con sus precios, alcances y add-ons.' },
      { id: 'categories', label: 'Categorías', icon: FolderTree, description: 'Familias y subcategorías con las que se organiza el catálogo.' },
      { id: 'import', label: 'Carga masiva', icon: Upload, description: 'Plantillas de Excel para cargar o comparar contra el catálogo.' },
    ],
  },
  {
    title: 'Comercial',
    items: [
      { id: 'clients', label: 'Clientes', icon: Building2, description: 'Clientes y contactos disponibles para cotizar.' },
      { id: 'trm', label: 'TRM', icon: TrendingUp, description: 'Tasa de cambio con la que se calculan los totales en dólares.' },
    ],
  },
  {
    title: 'Accesos',
    items: [
      { id: 'users', label: 'Usuarios', icon: UserCog, description: 'Quién usa SmartBid, con qué rol entra y qué ha cotizado.' },
    ],
  },
];
const SECTIONS = GROUPS.flatMap((g) => g.items);

interface AdminPageProps {
  onBack: () => void;
}

export function AdminPage({ onBack }: AdminPageProps) {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<AdminTab>('products');
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (text: string, error?: boolean) => setToast({ text, error });

  // Guard: solo ADMIN
  if (user?.role !== 'ADMIN') {
    return (
      <div className="app-shell">
        <div className="center-screen">
          <div className="empty-state">
            <div className="icon">
              <ShieldAlert size={36} />
            </div>
            Acceso restringido: este módulo es solo para Administradores
            <div style={{ marginTop: 16 }}>
              <button className="btn-add" onClick={onBack}>
                <ArrowLeft size={14} /> Volver al catálogo
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const initials = (user.fullName ?? '?')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const section = SECTIONS.find((x) => x.id === tab) ?? SECTIONS[0];
  const SectionIcon = section.icon;

  return (
    <div className="app-shell">
      <header className="topbar">
        <Brand />
        <span className="admin-topbar-title">Administración</span>
        <div className="topbar-spacer" />
        <button className="family-tab" onClick={onBack}>
          <ArrowLeft size={15} /> Volver al catálogo
        </button>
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
      </header>

      <div className="admin-layout">
        <nav className="admin-nav" aria-label="Secciones de administración">
          {GROUPS.map((g) => (
            <div key={g.title} className="admin-nav-group">
              <span className="admin-nav-title">{g.title}</span>
              {g.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className={`admin-nav-item ${tab === item.id ? 'active' : ''}`}
                    aria-current={tab === item.id ? 'page' : undefined}
                    onClick={() => setTab(item.id)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <main className="admin-main">
          <div className="admin-heading">
            <span className="admin-heading-icon">
              <SectionIcon size={20} />
            </span>
            <div>
              <h1>{section.label}</h1>
              <p>{section.description}</p>
            </div>
          </div>

          <div className="admin-body">
            {tab === 'products' && <ProductsAdmin notify={notify} />}
            {tab === 'categories' && <CategoriesAdmin notify={notify} />}
            {tab === 'trm' && <TrmAdmin notify={notify} />}
            {tab === 'clients' && <ClientsAdmin notify={notify} />}
            {tab === 'users' && <UsersAdmin notify={notify} />}
            {tab === 'import' && <BulkImport notify={notify} />}
          </div>
        </main>
      </div>

      <AppFooter />

      {toast && <div className={`toast ${toast.error ? 'error' : ''}`}>{toast.text}</div>}
    </div>
  );
}
