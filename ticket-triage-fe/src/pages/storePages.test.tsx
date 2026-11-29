import React from "react";
import { QueryClient, QueryClientProvider, UseQueryResult } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as hooks from "../api/hooks";
import type {
  AspectMetaItem,
  CategoryOut,
  ProductDetailResponse,
  ProductListResponse,
  TicketOut,
} from "../api/schema";
import { AppRoutes } from "../App";
import { TicketTable } from "../components/tickets/TicketTable";
import * as authModule from "../lib/auth";
import { MOCK_ASPECTS, MOCK_TICKETS } from "../mocks/tickets";
import { AdminAccessDeniedPage } from "./AdminAccessDeniedPage";
import { AuthPage } from "./AuthPage";
import { ProductDetailPage } from "./ProductDetailPage";
import { StorefrontPage } from "./StorefrontPage";

vi.mock("../api/hooks", () => ({
  useAspects: vi.fn(),
  useCategories: vi.fn(),
  useProducts: vi.fn(),
  useProductDetail: vi.fn(),
  useSubmitReview: vi.fn(),
  useHealth: vi.fn(),
  useTickets: vi.fn(),
  useStatsOverview: vi.fn(),
  useAspectsStats: vi.fn(),
  useTriageTicket: vi.fn(),
  useUpdateStatus: vi.fn(),
}));

const mockedHooks = vi.mocked(hooks);

function makeQuery<T>(data: T, extra: Partial<UseQueryResult<T, Error>> = {}): UseQueryResult<T, Error> {
  return {
    data,
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
    ...extra,
  } as unknown as UseQueryResult<T, Error>;
}

const SAMPLE_CATEGORIES: CategoryOut[] = [
  { id: 1, slug: "smartphones", name: "Điện thoại", description: "Phones", icon: "smartphone", product_count: 1 },
  { id: 2, slug: "laptops", name: "Laptop", description: "Laptops", icon: "laptop", product_count: 1 },
];

const SAMPLE_PRODUCT_LIST: ProductListResponse = {
  items: [
    {
      id: 1,
      category_id: 1,
      category_slug: "smartphones",
      category_name: "Điện thoại",
      slug: "aerophone-pro-256",
      name: "AeroPhone Pro 256GB",
      short_description: "Flagship camera 50MP, bộ nhớ 256GB.",
      description: "Mô tả đầy đủ AeroPhone Pro 256GB.",
      price: 749,
      image_url: "/images/products/aerophone-pro.svg",
      sku: "PH-AERO-256",
      stock: 18,
      created_at: "2026-01-01T00:00:00Z",
      total_reviews: 11,
      satisfaction_rate: 0.7273,
      top_ranked_aspects: [
        {
          aspect_id: "product_quality",
          name_vi: "Chất lượng sản phẩm",
          description: "Độ bền & tính năng",
          rank: 1,
          total_mentions: 9,
          positive_count: 7,
          neutral_count: 1,
          negative_count: 1,
          positive_ratio: 0.7778,
          ranking_score: 0.7273,
          sentiment_summary: "positive",
          is_highly_rated: true,
          top_terms: ["camera", "battery"],
        },
      ],
    },
  ],
  total: 1,
  limit: 50,
  offset: 0,
};

const SAMPLE_DETAIL: ProductDetailResponse = {
  product: {
    id: 1,
    category_id: 1,
    category_slug: "smartphones",
    category_name: "Điện thoại",
    slug: "aerophone-pro-256",
    name: "AeroPhone Pro 256GB",
    short_description: "Flagship camera 50MP.",
    description: "Mô tả đầy đủ AeroPhone Pro 256GB.",
    price: 749,
    image_url: "/images/products/aerophone-pro.svg",
    sku: "PH-AERO-256",
    stock: 18,
    created_at: "2026-01-01T00:00:00Z",
  },
  insights: {
    total_reviews: 11,
    positive_review_count: 8,
    neutral_review_count: 1,
    negative_review_count: 2,
    satisfaction_rate: 0.7273,
    summary_text_vi: "Top khía cạnh được đánh giá cao: #1 Chất lượng sản phẩm (78% tích cực).",
    aspects: SAMPLE_PRODUCT_LIST.items[0].top_ranked_aspects,
    top_ranked_aspects: SAMPLE_PRODUCT_LIST.items[0].top_ranked_aspects,
  },
  reviews: [
    {
      id: 10,
      product_id: 1,
      user_id: 2,
      author_name: "Maya Patel",
      ticket_id: 501,
      title: "Awesome phone",
      content: "Camera quality is awesome and battery lasts all day.",
      sentiment_label: "positive",
      confidence: 0.94,
      priority_score: 15,
      priority_level: "LOW",
      needs_manual_review: false,
      aspects: [{ aspect: "product_quality", sentiment: "positive", confidence: 0.94 }],
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: 11,
      product_id: 1,
      user_id: 2,
      author_name: "Minh Khách Hàng",
      ticket_id: 502,
      title: null,
      content: "Cáp sạc điện thoại và phích cắm USB.",
      sentiment_label: "neutral",
      confidence: 0.62,
      priority_score: 50,
      priority_level: "MEDIUM",
      needs_manual_review: true,
      aspects: [{ aspect: "product_quality", sentiment: "neutral", confidence: 0.62 }],
      created_at: "2026-01-01T00:00:00Z",
    },
  ],
  total_filtered_reviews: 2,
};

function renderPage(node: React.ReactNode, entry = "/"): string {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <StaticRouter location={entry}>{node}</StaticRouter>
    </QueryClientProvider>,
  );
}

describe("Storefront & Auth UI pages (Phase 4-5)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();

    mockedHooks.useAspects.mockReturnValue(makeQuery<AspectMetaItem[]>(MOCK_ASPECTS));
    mockedHooks.useCategories.mockReturnValue(makeQuery<CategoryOut[]>(SAMPLE_CATEGORIES));
    mockedHooks.useProducts.mockReturnValue(makeQuery<ProductListResponse>(SAMPLE_PRODUCT_LIST));
    mockedHooks.useProductDetail.mockReturnValue(makeQuery<ProductDetailResponse>(SAMPLE_DETAIL));
    mockedHooks.useSubmitReview.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useSubmitReview>);
    mockedHooks.useUpdateStatus.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useUpdateStatus>);
  });

  it("StorefrontPage renders API products, Top #1 aspect, zero star ratings, and loading/error states", () => {
    const html = renderPage(<StorefrontPage />, "/");
    expect(html).toContain("AeroPhone Pro 256GB");
    expect(html).toContain("73% tích cực");
    expect(html).toContain("#1");
    expect(html).toContain("Chất lượng sản phẩm");
    expect(html).toContain("Điện thoại");
    expect(html).not.toContain("★");
    expect(html).not.toContain("/5");

    mockedHooks.useProducts.mockReturnValue(makeQuery(SAMPLE_PRODUCT_LIST, { isLoading: true }));
    expect(renderPage(<StorefrontPage />, "/")).toContain('aria-busy="true"');

    mockedHooks.useProducts.mockReturnValue(makeQuery(SAMPLE_PRODUCT_LIST, { isError: true }));
    expect(renderPage(<StorefrontPage />, "/")).toContain("Không thể tải danh mục sản phẩm");
  });

  it("ProductDetailPage renders Bayesian Top #1, aspect/sentiment chips, and hides internal triage info", () => {
    vi.spyOn(authModule, "useOptionalAuth").mockReturnValue(null);
    const guestHtml = renderPage(<ProductDetailPage />, "/products/aerophone-pro-256");
    expect(guestHtml).toContain("AeroPhone Pro 256GB");
    expect(guestHtml).toContain("Bayesian: 0.727");
    expect(guestHtml).toContain("Awesome phone");
    expect(guestHtml).toContain("Chất lượng sản phẩm (Tích cực)");
    expect(guestHtml).not.toContain("Cần duyệt thủ công");
    expect(guestHtml).toContain("Đăng nhập để gửi đánh giá");
    expect(guestHtml).toContain("/login?next=%2Fproducts%2Faerophone-pro-256");
    expect(guestHtml).not.toContain("Ticket #501");

    vi.spyOn(authModule, "useOptionalAuth").mockReturnValue({
      token: "admin-jwt",
      user: {
        id: 1,
        email: "admin@triage.shop",
        full_name: "Quản trị viên Triage",
        role: "admin",
        created_at: "2026-01-01T00:00:00Z",
      },
      isInitializing: false,
      isBusy: false,
      error: null,
      clearError: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    });
    const adminHtml = renderPage(<ProductDetailPage />, "/products/aerophone-pro-256");
    expect(adminHtml).toContain("Gửi đánh giá");
    expect(adminHtml).not.toContain("Thử nhanh:");
    expect(adminHtml).not.toContain("Ticket #501");
    expect(adminHtml).not.toContain("Cần duyệt thủ công");
  });

  it("AuthPage, AdminAccessDeniedPage, and TicketTable storefront provenance render accurately", () => {
    vi.spyOn(authModule, "useAuth").mockReturnValue({
      token: null,
      user: null,
      isInitializing: false,
      isBusy: false,
      error: null,
      clearError: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    });

    const loginHtml = renderPage(<AuthPage mode="login" />, "/login");
    expect(loginHtml).toContain("customer@triage.shop");
    expect(loginHtml).toContain("admin@triage.shop");
    expect(loginHtml).toContain("Đánh giá minh bạch hơn với AI ABSA");

    const registerHtml = renderPage(<AuthPage mode="register" />, "/register");
    expect(registerHtml).toContain("Tạo tài khoản khách hàng");

    const deniedHtml = renderPage(<AdminAccessDeniedPage />, "/admin/access-denied");
    expect(deniedHtml).toContain("Khu vực chỉ dành cho Quản trị viên");

    const storefrontTicket: TicketOut = {
      ...MOCK_TICKETS[0],
      source: "storefront_review",
      product_name: "AeroPhone Pro 256GB",
      product_slug: "aerophone-pro-256",
      author_name: "Alex Chen",
    };
    const tableHtml = renderPage(<TicketTable tickets={[storefrontTicket]} />, "/admin/inbox");
    expect(tableHtml).toContain("AeroPhone Pro 256GB");
    expect(tableHtml).toContain("Alex Chen");

    // Initializing session state on /admin/inbox shows auth check rather than kicking user out
    vi.spyOn(authModule, "useAuth").mockReturnValue({
      token: "pending-jwt",
      user: null,
      isInitializing: true,
      isBusy: false,
      error: null,
      clearError: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    });
    const gateLoadingHtml = renderPage(<AppRoutes />, "/admin/inbox");
    expect(gateLoadingHtml).toContain("Đang xác thực phiên quản trị...");
  });
});
