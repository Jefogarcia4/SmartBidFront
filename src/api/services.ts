import { http, tokenStore } from './http';
import { acquireMicrosoftToken, microsoftLogout } from '../auth/msal';
import type {
  ApiKeyAdminDto,
  ApiKeyDto,
  IssuedApiKeyDto,
  UserOptionDto,
  AddBaseItemDto,
  CategoryDto,
  ChangeStatusDto,
  QuotationListItemDto,
  ClientDto,
  ContactDto,
  CreateCategoryDto,
  CreateClientDto,
  CreateContactDto,
  CreateExchangeRateDto,
  CreateProductDto,
  CreateQuotationDto,
  CreateSubcategoryDto,
  CurrentUser,
  DeliveryRoleDto,
  ExchangeRateDto,
  PackageTypeDto,
  PricingSettingsDto,
  ProductDto,
  QuotationDto,
  SubcategoryDto,
  UpdateCategoryDto,
  UpdateClientDto,
  UpdateProductDto,
  UpdateSubcategoryDto,
  CatalogImportOptions,
  CatalogImportPreview,
  CatalogImportResult,
  CatalogCompareApplyResult,
  CatalogCompareResult,
  CatalogCompareSelection,
  SowChatEvent,
  RoleCode,
  UserAdminDto,
} from '../types/api';

export const authApi = {
  /** Valida credenciales Basic contra /api/auth/me. */
  async login(email: string, password: string): Promise<CurrentUser> {
    tokenStore.set(email, password);
    try {
      return await http.get<CurrentUser>('/api/auth/me');
    } catch (e) {
      tokenStore.clear();
      throw e;
    }
  },
  /** Login con Office 365: popup de Microsoft y validación del token contra el API. */
  async loginWithMicrosoft(): Promise<CurrentUser> {
    const token = await acquireMicrosoftToken();
    tokenStore.setBearer(token);
    try {
      return await http.get<CurrentUser>('/api/auth/me');
    } catch (e) {
      tokenStore.clear();
      throw e;
    }
  },
  /** SOLO DEV: simula el SSO sin Azure ("Bearer dev:<email>", aceptado por el API en Development). */
  async loginWithMicrosoftDev(email: string): Promise<CurrentUser> {
    tokenStore.setBearer(`dev:${email}`);
    try {
      return await http.get<CurrentUser>('/api/auth/me');
    } catch (e) {
      tokenStore.clear();
      throw e;
    }
  },
  me: () => http.get<CurrentUser>('/api/auth/me'),
  logout: () => {
    tokenStore.clear();
    void microsoftLogout();
  },
};

/** API keys personales para la integración con FlexGPT. */
/** Usuarios para el ADMIN. Sus cotizaciones se piden con quotationsApi.search({ userId }). */
export const adminUsersApi = {
  list: () => http.get<UserAdminDto[]>('/api/admin/users'),
  /** Rige desde la siguiente petición del usuario; él lo verá al recargar. */
  changeRole: (userId: number, role: RoleCode) =>
    http.put<UserAdminDto>(`/api/admin/users/${userId}/role`, { role }),
};

/** Chat del SOW con el agente de Claude. El servidor guarda la key: el navegador nunca habla con Claude. */
export const sowChatApi = {
  /** Abre una conversación nueva para la cotización. */
  start: (numero: string) => http.post<{ sesionId: string }>('/api/sow-chat/sesiones', { numero }),
  /** Envía un mensaje; `onEvent` recibe lo que el agente va produciendo hasta terminar su turno. */
  send: (sesionId: string, texto: string, onEvent: (e: SowChatEvent) => void, signal?: AbortSignal) =>
    http.eventStream<SowChatEvent>(
      `/api/sow-chat/sesiones/${encodeURIComponent(sesionId)}/mensajes`,
      { texto },
      onEvent,
      signal,
    ),
};

export const apiKeysApi = {
  mine: () => http.get<ApiKeyDto[]>('/api/apikeys'),
  /** El valor en claro solo viene en esta respuesta; después solo queda su hash. */
  create: (name: string, expiresInDays?: number | null) =>
    http.post<IssuedApiKeyDto>('/api/apikeys', { name, expiresInDays: expiresInDays ?? null }),
  revoke: (id: number) => http.del<void>(`/api/apikeys/${id}`),

  // --- Solo ADMIN ---
  all: (userId?: number) =>
    http.get<ApiKeyAdminDto[]>(`/api/admin/apikeys${userId ? `?userId=${userId}` : ''}`),
  users: () => http.get<UserOptionDto[]>('/api/admin/apikeys/users'),
  /** Emite una key a nombre de otro usuario, para entregársela. */
  createFor: (userId: number, name: string, expiresInDays?: number | null) =>
    http.post<IssuedApiKeyDto>('/api/admin/apikeys', {
      userId,
      name,
      expiresInDays: expiresInDays ?? null,
    }),
  revokeAny: (id: number) => http.del<void>(`/api/admin/apikeys/${id}`),
};

export const catalogApi = {
  categories: () => http.get<CategoryDto[]>('/api/categories'),
  createCategory: (dto: CreateCategoryDto) => http.post<CategoryDto>('/api/categories', dto),
  updateCategory: (id: number, dto: UpdateCategoryDto) =>
    http.put<CategoryDto>(`/api/categories/${id}`, dto),

  subcategories: (categoryId?: number) =>
    http.get<SubcategoryDto[]>(
      `/api/subcategories${categoryId ? `?categoryId=${categoryId}` : ''}`,
    ),
  createSubcategory: (dto: CreateSubcategoryDto) =>
    http.post<SubcategoryDto>('/api/subcategories', dto),
  updateSubcategory: (id: number, dto: UpdateSubcategoryDto) =>
    http.put<SubcategoryDto>(`/api/subcategories/${id}`, dto),

  /** Tipos de paquete y roles de entrega: catálogos de apoyo de la ficha del paquete. */
  packageTypes: () => http.get<PackageTypeDto[]>('/api/catalog/package-types'),
  deliveryRoles: () => http.get<DeliveryRoleDto[]>('/api/catalog/delivery-roles'),

  products: (filter: {
    categoryId?: number;
    subcategoryId?: number;
    search?: string;
    isAddOn?: boolean;
    packageTypeId?: number;
    platform?: string;
    /** undefined = solo activos (catálogo); null = todos (admin) */
    isActive?: boolean | null;
  }) => {
    const qs = new URLSearchParams();
    if (filter.categoryId) qs.set('categoryId', String(filter.categoryId));
    if (filter.subcategoryId) qs.set('subcategoryId', String(filter.subcategoryId));
    if (filter.search) qs.set('search', filter.search);
    if (filter.isAddOn !== undefined) qs.set('isAddOn', String(filter.isAddOn));
    if (filter.packageTypeId) qs.set('packageTypeId', String(filter.packageTypeId));
    if (filter.platform) qs.set('platform', filter.platform);
    if (filter.isActive !== null) qs.set('isActive', String(filter.isActive ?? true));
    return http.get<ProductDto[]>(`/api/products?${qs.toString()}`);
  },
  createProduct: (dto: CreateProductDto) => http.post<ProductDto>('/api/products', dto),
  updateProduct: (id: number, dto: UpdateProductDto) =>
    http.put<ProductDto>(`/api/products/${id}`, dto),
  deactivateProduct: (id: number) => http.del<void>(`/api/products/${id}`),
  compatibleAddOns: (productId: number) =>
    http.get<ProductDto[]>(`/api/products/${productId}/addons`),
  linkAddOn: (productId: number, addOnId: number) =>
    http.post<void>(`/api/products/${productId}/addons`, { addOnId }),
  unlinkAddOn: (productId: number, addOnId: number) =>
    http.del<void>(`/api/products/${productId}/addons/${addOnId}`),
};

export const clientsApi = {
  list: (search?: string) =>
    http.get<ClientDto[]>(`/api/clients${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  create: (dto: CreateClientDto) => http.post<ClientDto>('/api/clients', dto),
  update: (id: number, dto: UpdateClientDto) => http.put<ClientDto>(`/api/clients/${id}`, dto),
  addContact: (clientId: number, dto: CreateContactDto) =>
    http.post<ContactDto>(`/api/clients/${clientId}/contacts`, dto),
};

export const settingsApi = {
  getPricing: () => http.get<PricingSettingsDto>('/api/settings/pricing'),
  setPricing: (dto: PricingSettingsDto) =>
    http.put<PricingSettingsDto>('/api/settings/pricing', dto),
};

export const exchangeRatesApi = {
  list: () => http.get<ExchangeRateDto[]>('/api/exchangerates'),
  current: () => http.get<ExchangeRateDto>('/api/exchangerates/current'),
  create: (dto: CreateExchangeRateDto) => http.post<ExchangeRateDto>('/api/exchangerates', dto),
};

export const quotationsApi = {
  create: (dto: CreateQuotationDto) => http.post<QuotationDto>('/api/quotations', dto),
  addItem: (quotationId: number, dto: AddBaseItemDto) =>
    http.post<QuotationDto>(`/api/quotations/${quotationId}/items`, dto),
  get: (id: number) => http.get<QuotationDto>(`/api/quotations/${id}`),
  search: (filter: {
    userId?: number;
    clientId?: number;
    statusId?: number;
    fromDate?: string;
    toDate?: string;
  }) => {
    const qs = new URLSearchParams();
    if (filter.userId) qs.set('userId', String(filter.userId));
    if (filter.clientId) qs.set('clientId', String(filter.clientId));
    if (filter.statusId) qs.set('statusId', String(filter.statusId));
    if (filter.fromDate) qs.set('fromDate', filter.fromDate);
    if (filter.toDate) qs.set('toDate', filter.toDate);
    return http.get<QuotationListItemDto[]>(`/api/quotations?${qs.toString()}`);
  },
  changeStatus: (id: number, dto: ChangeStatusDto) =>
    http.put<QuotationDto>(`/api/quotations/${id}/status`, dto),
  /** Documento Word de la cotización (textos redactados con FlexGPT en el backend). */
  generateDocument: (id: number) => http.blob(`/api/quotations/${id}/document`),
};

/**
 * Carga masiva del catálogo. El archivo viaja en las DOS llamadas en vez de quedar guardado en
 * el servidor: así `aplicar` valida contra exactamente lo que va a cargar, y no hay estado
 * temporal que pueda vencerse entre la vista previa y la confirmación.
 */
export const catalogImportApi = {
  hojas: (archivo: File) => {
    const fd = new FormData();
    fd.append('archivo', archivo);
    return http.form<string[]>('/api/catalog/import/sheets', fd);
  },

  previa: (archivo: File, opciones: CatalogImportOptions) =>
    http.form<CatalogImportPreview>('/api/catalog/import/preview', cuerpo(archivo, opciones)),

  aplicar: (archivo: File, opciones: CatalogImportOptions) =>
    http.form<CatalogImportResult>('/api/catalog/import/apply', cuerpo(archivo, opciones)),

  /** Diferencias producto por producto contra la base. No escribe nada. */
  comparar: (archivo: File, opciones: CatalogImportOptions) =>
    http.form<CatalogCompareResult>('/api/catalog/import/compare', cuerpo(archivo, opciones)),

  /** Aplica solo lo marcado. El servidor vuelve a comparar contra el archivo antes de escribir. */
  aplicarComparacion: (
    archivo: File,
    opciones: CatalogImportOptions,
    seleccion: CatalogCompareSelection,
  ) => {
    const fd = cuerpo(archivo, opciones);
    fd.append('seleccion', JSON.stringify(seleccion));
    return http.form<CatalogCompareApplyResult>('/api/catalog/import/compare/apply', fd);
  },

  /** El catálogo en Excel, en el formato que `comparar` lee de vuelta. */
  exportar: (categoryId: number | null, incluirInactivos: boolean) => {
    const q = new URLSearchParams({ includeInactive: String(incluirInactivos) });
    if (categoryId != null) q.set('categoryId', String(categoryId));
    return http.blob(`/api/catalog/export?${q.toString()}`);
  },
};

function cuerpo(archivo: File, opciones: CatalogImportOptions): FormData {
  const fd = new FormData();
  fd.append('archivo', archivo);
  // Las opciones van como JSON: llevan un diccionario adentro (el mapa de soluciones) y eso no
  // entra bien en campos sueltos de formulario.
  fd.append('opciones', JSON.stringify(opciones));
  return fd;
}
