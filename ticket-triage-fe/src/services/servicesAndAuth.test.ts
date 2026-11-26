import { afterEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/queryKeys";
import { FetchHttpClient } from "./http/fetchHttpClient";
import { createMockServices } from "./mock/mockServices";
import { LocalStorageTokenStorage, MemoryTokenStorage } from "./storage/localStorageToken";

describe("Frontend DIP services, token storage & mock adapter", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("stores and clears tokens safely in MemoryTokenStorage and SSR LocalStorageTokenStorage", () => {
    const mem = new MemoryTokenStorage("init-jwt");
    expect(mem.getToken()).toBe("init-jwt");
    mem.setToken("next-jwt");
    expect(mem.getToken()).toBe("next-jwt");
    mem.setToken(null);
    expect(mem.getToken()).toBeNull();

    const ls = new LocalStorageTokenStorage();
    expect(ls.getToken()).toBeNull();
    ls.setToken("ignored-in-node");
  });

  it("attaches Bearer token on FetchHttpClient and triggers onUnauthorized on 401", async () => {
    const storage = new MemoryTokenStorage("secret-jwt");
    const client = new FetchHttpClient(storage, "https://api.example.com/");
    const unauthorized = vi.fn();
    client.setUnauthorizedHandler(unauthorized);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/me")) {
        return new Response(JSON.stringify({ id: 1, email: "admin@triage.shop" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/auth/login")) {
        return new Response(JSON.stringify({ detail: "Sai mật khẩu" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ detail: "Hết hạn JWT" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    await client.get("/auth/me");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/api/v1/auth/me",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer secret-jwt",
        }),
      }),
    );

    await expect(client.post("/auth/login", {}, { skipAuth: true })).rejects.toMatchObject({ status: 401 });
    expect(unauthorized).not.toHaveBeenCalled();

    await expect(client.get("/tickets")).rejects.toMatchObject({ status: 401, detail: "Hết hạn JWT" });
    expect(unauthorized).toHaveBeenCalledTimes(1);
  });

  it("supports mock auth, catalog queries, Bayesian Top 1-2-3, and review -> ticket flow", async () => {
    const storage = new MemoryTokenStorage();
    const services = createMockServices(storage);

    const authResp = await services.auth.login({
      email: "customer@triage.shop",
      password: "Customer@123",
    });
    storage.setToken(authResp.access_token);
    expect(authResp.user.role).toBe("customer");
    expect((await services.auth.me()).email).toBe("customer@triage.shop");

    const categories = await services.storefront.listCategories();
    expect(categories.map((c) => c.slug)).toEqual(["smartphones", "laptops", "accessories"]);

    const products = await services.storefront.listProducts({ category: "smartphones" });
    expect(products.items.map((p) => p.slug)).toEqual([
      "aerophone-pro-256",
      "nova-5g-lite",
      "zenith-ultra-5g",
    ]);

    const detailBefore = await services.storefront.getProductDetail("aerophone-pro-256");
    expect(detailBefore.insights.top_ranked_aspects[0]?.rank).toBe(1);

    const created = await services.storefront.submitReview("aerophone-pro-256", {
      title: "Urgent payment bug",
      content: "I was charged twice and need an urgent refund!",
    });
    expect(created.triage.priority_level).toBe("CRITICAL");
    expect(created.insights.total_reviews).toBe(detailBefore.insights.total_reviews + 1);

    const queue = await services.adminTriage.listTickets({ limit: 10, offset: 0 });
    expect(queue.items[0]?.id).toBe(created.triage.ticket_id);
    expect(queue.items[0]?.source).toBe("storefront_review");
    expect(queue.items[0]?.product_slug).toBe("aerophone-pro-256");

    expect(queryKeys.store.categories).toEqual(["store", "categories"]);
    expect(queryKeys.store.productDetail("aerophone-pro-256", { aspect: "shipping" })).toEqual([
      "store",
      "product",
      "aerophone-pro-256",
      { aspect: "shipping" },
    ]);
  });
});
