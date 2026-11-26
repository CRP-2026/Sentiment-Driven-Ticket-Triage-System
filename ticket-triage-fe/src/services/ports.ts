import type {
  AspectMetaItem,
  AspectStatItem,
  AuthResponse,
  CategoryOut,
  HealthResponse,
  ImageUploadResponse,
  LoginIn,
  ProductDetailResponse,
  ProductListResponse,
  RegisterIn,
  ReviewCreateIn,
  ReviewCreateResponse,
  StatsOverview,
  StatusUpdateIn,
  TicketCreateIn,
  TicketListResponse,
  TicketOut,
  UserOut,
} from "../api/schema";

export interface HttpRequestOptions {
  headers?: Record<string, string>;
  skipAuth?: boolean;
}

export interface HttpClientPort {
  get<T>(path: string, options?: HttpRequestOptions): Promise<T>;
  post<T>(path: string, body: unknown, options?: HttpRequestOptions): Promise<T>;
  patch<T>(path: string, body: unknown, options?: HttpRequestOptions): Promise<T>;
  postForm<T>(path: string, formData: FormData, options?: HttpRequestOptions): Promise<T>;
}

export interface TokenStoragePort {
  getToken(): string | null;
  setToken(token: string | null): void;
}

export interface AuthServicePort {
  login(payload: LoginIn): Promise<AuthResponse>;
  register(payload: RegisterIn): Promise<AuthResponse>;
  me(): Promise<UserOut>;
}

export interface ProductListQuery {
  category?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface ProductDetailQuery {
  aspect?: string;
  limit?: number;
  offset?: number;
}

export interface StorefrontServicePort {
  listCategories(): Promise<CategoryOut[]>;
  listProducts(query?: ProductListQuery): Promise<ProductListResponse>;
  getProductDetail(slug: string, query?: ProductDetailQuery): Promise<ProductDetailResponse>;
  submitReview(slug: string, payload: ReviewCreateIn): Promise<ReviewCreateResponse>;
  uploadProductImage(file: File, folder?: string): Promise<ImageUploadResponse>;
}

export interface TicketListQuery {
  status?: string;
  aspect?: string;
  sentiment?: string;
  limit?: number;
  offset?: number;
}

export interface AdminTriageServicePort {
  getHealth(): Promise<HealthResponse>;
  listAspectsMeta(): Promise<AspectMetaItem[]>;
  listTickets(query?: TicketListQuery): Promise<TicketListResponse>;
  getTicketDetail(id: number): Promise<TicketOut>;
  triageTicket(payload: TicketCreateIn): Promise<TicketOut>;
  updateTicketStatus(id: number, payload: StatusUpdateIn): Promise<TicketOut>;
  getStatsOverview(): Promise<StatsOverview>;
  getAspectsStats(): Promise<AspectStatItem[]>;
}

export interface ServicesBundle {
  mode: "http" | "mock";
  tokenStorage: TokenStoragePort;
  auth: AuthServicePort;
  storefront: StorefrontServicePort;
  adminTriage: AdminTriageServicePort;
  setUnauthorizedHandler(handler: (() => void) | null): void;
}
