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
} from "../../api/schema";
import type {
  AdminTriageServicePort,
  AuthServicePort,
  HttpClientPort,
  ProductDetailQuery,
  ProductListQuery,
  ServicesBundle,
  StorefrontServicePort,
  TicketListQuery,
  TokenStoragePort,
} from "../ports";
import { FetchHttpClient } from "./fetchHttpClient";

export function createHttpAuthService(http: HttpClientPort): AuthServicePort {
  return {
    login: (payload: LoginIn) => http.post<AuthResponse>("/auth/login", payload, { skipAuth: true }),
    register: (payload: RegisterIn) => http.post<AuthResponse>("/auth/register", payload, { skipAuth: true }),
    me: () => http.get<UserOut>("/auth/me"),
  };
}

export function createHttpStorefrontService(http: HttpClientPort): StorefrontServicePort {
  return {
    listCategories: () => http.get<CategoryOut[]>("/store/categories"),
    listProducts: (query: ProductListQuery = {}) => {
      const params = new URLSearchParams();
      if (query.category) params.set("category", query.category);
      if (query.q) params.set("q", query.q);
      if (query.limit !== undefined) params.set("limit", String(query.limit));
      if (query.offset !== undefined) params.set("offset", String(query.offset));
      const qs = params.toString();
      return http.get<ProductListResponse>(qs ? `/store/products?${qs}` : "/store/products");
    },
    getProductDetail: (slug: string, query: ProductDetailQuery = {}) => {
      const params = new URLSearchParams();
      if (query.aspect) params.set("aspect", query.aspect);
      if (query.limit !== undefined) params.set("limit", String(query.limit));
      if (query.offset !== undefined) params.set("offset", String(query.offset));
      const qs = params.toString();
      const safeSlug = encodeURIComponent(slug);
      return http.get<ProductDetailResponse>(qs ? `/store/products/${safeSlug}?${qs}` : `/store/products/${safeSlug}`);
    },
    submitReview: (slug: string, payload: ReviewCreateIn) =>
      http.post<ReviewCreateResponse>(`/store/products/${encodeURIComponent(slug)}/reviews`, payload),
    uploadProductImage: (file: File, folder = "products") => {
      const formData = new FormData();
      formData.append("file", file);
      return http.postForm<ImageUploadResponse>(
        `/store/uploads/image?folder=${encodeURIComponent(folder)}`,
        formData,
      );
    },
  };
}

export function createHttpAdminTriageService(http: HttpClientPort): AdminTriageServicePort {
  return {
    getHealth: () => http.get<HealthResponse>("/health"),
    listAspectsMeta: () => http.get<AspectMetaItem[]>("/meta/aspects"),
    listTickets: (query: TicketListQuery = {}) => {
      const params = new URLSearchParams();
      if (query.limit !== undefined) params.set("limit", String(query.limit));
      if (query.offset !== undefined) params.set("offset", String(query.offset));
      if (query.status) params.set("status", query.status);
      if (query.aspect) params.set("aspect", query.aspect);
      if (query.sentiment) params.set("sentiment", query.sentiment);
      const qs = params.toString();
      return http.get<TicketListResponse>(qs ? `/tickets?${qs}` : "/tickets");
    },
    getTicketDetail: (id: number) => http.get<TicketOut>(`/tickets/${id}`),
    triageTicket: (payload: TicketCreateIn) => http.post<TicketOut>("/tickets", payload),
    updateTicketStatus: (id: number, payload: StatusUpdateIn) =>
      http.patch<TicketOut>(`/tickets/${id}/status`, payload),
    getStatsOverview: () => http.get<StatsOverview>("/stats/overview"),
    getAspectsStats: () => http.get<AspectStatItem[]>("/stats/aspects"),
  };
}

export function createHttpServices(tokenStorage: TokenStoragePort, baseUrl?: string): ServicesBundle {
  const http = new FetchHttpClient(tokenStorage, baseUrl);
  return {
    mode: "http",
    tokenStorage,
    auth: createHttpAuthService(http),
    storefront: createHttpStorefrontService(http),
    adminTriage: createHttpAdminTriageService(http),
    setUnauthorizedHandler: (handler) => http.setUnauthorizedHandler(handler),
  };
}
