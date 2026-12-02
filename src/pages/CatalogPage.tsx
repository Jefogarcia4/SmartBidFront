import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { catalogApi } from '../api/services';
import type { CategoryDto, ProductDto, QuotationDto, SubcategoryDto } from '../types/api';
import { TopBar } from '../components/TopBar';
import { ProductTable } from '../components/ProductTable';
import { StatsBar } from '../components/StatsBar';
import { CartSidebar } from '../components/CartSidebar';
import { ExportModal } from '../components/ExportModal';
import { AppFooter } from '../components/AppFooter';

/** Mínimo de caracteres para buscar: con uno solo la consulta devolvería casi todo el catálogo. */
const MIN_SEARCH = 2;
const SEARCH_DEBOUNCE_MS = 300;

/** Dos filtros son el mismo si solo cambian mayúsculas o tildes («migracion» = «Migración»). */
function sameTerm(a: string, b: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  return norm(a) === norm(b);
}

/** Paquetes que aparecen en todos los resultados, en el orden del primero. */
function matchingAll(lists: ProductDto[][]): ProductDto[] {
  const [first = [], ...rest] = lists;
  const others = rest.map((l) => new Set(l.map((p) => p.productId)));
  return first.filter((p) => others.every((ids) => ids.has(p.productId)));
}

interface CatalogPageProps {
  onOpenAdmin?: () => void;
  onOpenQuotes?: () => void;
  onOpenIntegrations?: () => void;
}

export function CatalogPage({ onOpenAdmin, onOpenQuotes, onOpenIntegrations }: CatalogPageProps) {
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [subcategories, setSubcategories] = useState<SubcategoryDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<number | null>(null);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);

  // Lo que el usuario escribe y lo que efectivamente se consulta. Se separan para no disparar
  // una petición por cada tecla.
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  // Filtros fijados con Enter. Cada uno acota: se muestran los paquetes que cumplen todos.
  const [tags, setTags] = useState<string[]>([]);

  // Lo que se está escribiendo también filtra, como un filtro más, antes de fijarlo.
  const terms = useMemo(() => {
    const draft = query.length >= MIN_SEARCH && !tags.some((t) => sameTerm(t, query)) ? [query] : [];
    return [...tags, ...draft];
  }, [tags, query]);
  const searching = terms.length > 0;
  // Clave estable para el efecto: el arreglo cambia de identidad en cada render.
  const termsKey = JSON.stringify(terms);

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  // Categorías
  useEffect(() => {
    catalogApi
      .categories()
      .then((cs) => setCategories(cs.filter((c) => c.isActive)))
      .catch(() => setToast({ text: 'Error cargando categorías del API', error: true }));
  }, []);

  // Subcategorías de la categoría activa
  useEffect(() => {
    if (categoryId == null) return;
    setSubcategoryId(null);
    setProducts([]);
    catalogApi
      .subcategories(categoryId)
      .then((ss) => setSubcategories(ss.filter((s) => s.isActive)))
      .catch(() => setToast({ text: 'Error cargando subcategorías', error: true }));
  }, [categoryId]);

  // Productos: o los de la subcategoría activa, o los de la búsqueda global.
  //
  // La búsqueda manda y NO filtra por categoría a propósito: el comercial suele saber el código o
  // el nombre del paquete y no en qué rama del catálogo vive.
  useEffect(() => {
    if (!searching && subcategoryId == null) {
      setProducts([]);
      return;
    }

    // Con el debounce hay varias peticiones en vuelo: sin esta guarda, una respuesta vieja puede
    // pisar a una nueva y dejar en pantalla resultados que no corresponden a lo escrito.
    let cancelled = false;
    setLoadingProducts(true);
    // El API busca un término por vez: una consulta por filtro y se dejan los paquetes que
    // aparecen en todas.
    const request = searching
      ? Promise.all(terms.map((t) => catalogApi.products({ search: t }))).then(matchingAll)
      : catalogApi.products({ subcategoryId: subcategoryId! });
    request
      .then((ps) => {
        if (!cancelled) setProducts(ps);
      })
      .catch(() => {
        if (!cancelled) setToast({ text: 'Error cargando productos', error: true });
      })
      .finally(() => {
        if (!cancelled) setLoadingProducts(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- termsKey resume terms
  }, [searching, termsKey, subcategoryId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.categoryId === categoryId) ?? null,
    [categories, categoryId],
  );
  const activeSubcategory = useMemo(
    () => subcategories.find((s) => s.subcategoryId === subcategoryId) ?? null,
    [subcategories, subcategoryId],
  );

  function goHome() {
    clearSearch();
    setCategoryId(null);
    setSubcategoryId(null);
    setProducts([]);
  }

  /** Navegar por el catálogo cierra la búsqueda: son dos formas de llegar a lo mismo. */
  function pickCategory(id: number) {
    clearSearch();
    setCategoryId(id);
  }

  function pickSubcategory(id: number) {
    clearSearch();
    setSubcategoryId(id);
  }

  function clearSearch() {
    setSearch('');
    setQuery('');
    setTags([]);
  }

  /** Fija lo escrito como filtro. Los repetidos se ignoran, sin distinguir mayúsculas ni tildes. */
  function addTag() {
    const term = search.trim();
    if (term.length < MIN_SEARCH) return;
    if (!tags.some((t) => sameTerm(t, term))) setTags([...tags, term]);
    setSearch('');
    setQuery('');
  }

  function removeTag(tag: string) {
    setTags(tags.filter((t) => t !== tag));
  }

  function handleSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    } else if (e.key === 'Backspace' && search === '' && tags.length > 0) {
      setTags(tags.slice(0, -1));
    } else if (e.key === 'Escape') {
      // Primero lo que se está escribiendo; con la caja vacía, todos los filtros.
      if (search) {
        setSearch('');
        setQuery('');
      } else clearSearch();
    }
  }

  function handleQuotationCreated(q: QuotationDto) {
    setToast({ text: `Cotización ${q.number} creada correctamente` });
  }

  return (
    <div className="app-shell">
      <TopBar
        categories={categories}
        activeId={categoryId}
        onSelect={pickCategory}
        onOpenAdmin={onOpenAdmin}
        onOpenQuotes={onOpenQuotes}
        onOpenIntegrations={onOpenIntegrations}
      />

      <div className="app-body">
        <main>
          <nav className="breadcrumb">
            <a onClick={goHome}>Inicio</a>
            {searching ? (
              <>
                <span>›</span>
                <span>Búsqueda: {terms.map((t) => `«${t}»`).join(' + ')}</span>
              </>
            ) : (
              <>
                {activeCategory && (
                  <>
                    <span>›</span>
                    <a onClick={() => setSubcategoryId(null)}>{activeCategory.name}</a>
                  </>
                )}
                {activeSubcategory && (
                  <>
                    <span>›</span>
                    <span>{activeSubcategory.name}</span>
                  </>
                )}
              </>
            )}
          </nav>

          {/* Las subcategorías se esconden mientras se busca: sus resultados no son los de la
              búsqueda y tenerlas marcadas al lado de otra lista confunde. */}
          {activeCategory && !searching && (
            <div className="chips">
              {subcategories.map((s) => (
                <button
                  key={s.subcategoryId}
                  className={`chip ${s.subcategoryId === subcategoryId ? 'active' : ''}`}
                  onClick={() => pickSubcategory(s.subcategoryId)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          <div className="catalog-search">
            <Search size={16} />
            <div className="catalog-search-field">
              {tags.map((t) => (
                <span key={t} className="search-tag">
                  {t}
                  <button type="button" title={`Quitar «${t}»`} aria-label={`Quitar filtro ${t}`} onClick={() => removeTag(t)}>
                    <X size={12} />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKey}
                placeholder={
                  tags.length > 0
                    ? 'Agregar otro filtro y Enter…'
                    : 'Buscar en todo el catálogo (código, nombre, plataforma, alcance…) y Enter para fijarlo'
                }
                aria-label="Buscar paquetes en todo el catálogo. Enter fija el filtro; se pueden combinar varios."
              />
            </div>
            {searching && !loadingProducts && (
              <span className="catalog-search-count">
                {products.length} {products.length === 1 ? 'resultado' : 'resultados'}
              </span>
            )}
            {(search || tags.length > 0) && (
              <button className="catalog-search-clear" title="Quitar todos los filtros" onClick={clearSearch}>
                <X size={15} />
              </button>
            )}
          </div>

          <ProductTable
            products={products}
            loading={loadingProducts}
            hasSelection={searching || subcategoryId != null}
            searchTerm={searching ? terms.join(' + ') : undefined}
          />

          <StatsBar />
        </main>

        <CartSidebar onExport={() => setExportOpen(true)} />
      </div>

      <AppFooter />

      {exportOpen && (
        <ExportModal onClose={() => setExportOpen(false)} onSuccess={handleQuotationCreated} />
      )}

      {toast && <div className={`toast ${toast.error ? 'error' : ''}`}>{toast.text}</div>}
    </div>
  );
}
