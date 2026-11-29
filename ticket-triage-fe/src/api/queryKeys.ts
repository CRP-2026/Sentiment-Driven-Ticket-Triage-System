import type { ProductDetailQuery, ProductListQuery, TicketListQuery } from "../services/ports";

export const queryKeys = {
  tickets: {
    all: ["tickets"] as const,
    list: (filters: TicketListQuery) => ["tickets", "list", filters] as const,
    detail: (id: number) => ["tickets", "detail", id] as const,
  },
  aspects: ["meta", "aspects"] as const,
  stats: {
    overview: ["stats", "overview"] as const,
    aspects: ["stats", "aspects"] as const,
  },
  health: ["health"] as const,
  store: {
    categories: ["store", "categories"] as const,
    products: (filters: ProductListQuery) => ["store", "products", filters] as const,
    productDetail: (slug: string, filters: ProductDetailQuery) =>
      ["store", "product", slug, filters] as const,
  },
};
