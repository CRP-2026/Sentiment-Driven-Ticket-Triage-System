import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { POLL_HEALTH_MS, POLL_QUEUE_MS, POLL_STATS_MS } from "../lib/constants";
import { useServices } from "../services/ServiceProvider";
import type { ProductDetailQuery, ProductListQuery, TicketListQuery } from "../services/ports";
import { queryKeys } from "./queryKeys";
import type {
  AspectMetaItem,
  AspectStatItem,
  CategoryOut,
  HealthResponse,
  ProductDetailResponse,
  ProductListResponse,
  ReviewCreateIn,
  ReviewCreateResponse,
  StatsOverview,
  StatusUpdateIn,
  TicketCreateIn,
  TicketListResponse,
  TicketOut,
} from "./schema";

const TICKETS_LIST_QUERY_PREFIX = ["tickets", "list"] as const;

type UpdateStatusContext = {
  previousLists: Array<[readonly unknown[], TicketListResponse | undefined]>;
  previousDetail: TicketOut | undefined;
};

export function useHealth() {
  const { adminTriage } = useServices();
  return useQuery<HealthResponse>({
    queryKey: queryKeys.health,
    queryFn: () => adminTriage.getHealth(),
    refetchInterval: POLL_HEALTH_MS,
  });
}

export function useTickets(filters: TicketListQuery) {
  const { adminTriage } = useServices();
  return useQuery<TicketListResponse>({
    queryKey: queryKeys.tickets.list(filters),
    queryFn: () => adminTriage.listTickets(filters),
    refetchInterval: POLL_QUEUE_MS,
    staleTime: 2_000,
  });
}

export function useTicketDetail(id: number | null) {
  const { adminTriage } = useServices();
  return useQuery<TicketOut>({
    queryKey: queryKeys.tickets.detail(id ?? 0),
    queryFn: () => adminTriage.getTicketDetail(id as number),
    enabled: Boolean(id),
  });
}

export function useAspects() {
  const { adminTriage } = useServices();
  return useQuery<AspectMetaItem[]>({
    queryKey: queryKeys.aspects,
    queryFn: () => adminTriage.listAspectsMeta(),
    staleTime: 60_000 * 5,
  });
}

export function useStatsOverview() {
  const { adminTriage } = useServices();
  return useQuery<StatsOverview>({
    queryKey: queryKeys.stats.overview,
    queryFn: () => adminTriage.getStatsOverview(),
    refetchInterval: POLL_STATS_MS,
  });
}

export function useAspectsStats() {
  const { adminTriage } = useServices();
  return useQuery<AspectStatItem[]>({
    queryKey: queryKeys.stats.aspects,
    queryFn: () => adminTriage.getAspectsStats(),
    refetchInterval: POLL_STATS_MS,
  });
}

export function useTriageTicket() {
  const { adminTriage } = useServices();
  const queryClient = useQueryClient();
  return useMutation<TicketOut, Error, TicketCreateIn>({
    mutationFn: (payload) => adminTriage.triageTicket(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tickets.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stats.overview });
      queryClient.invalidateQueries({ queryKey: queryKeys.stats.aspects });
      queryClient.invalidateQueries({ queryKey: queryKeys.health });
    },
  });
}

export function useUpdateStatus() {
  const { adminTriage } = useServices();
  const queryClient = useQueryClient();
  return useMutation<TicketOut, Error, { id: number; payload: StatusUpdateIn }, UpdateStatusContext>({
    mutationFn: ({ id, payload }) => adminTriage.updateTicketStatus(id, payload),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tickets.all });

      const previousLists = queryClient.getQueriesData<TicketListResponse>({
        queryKey: TICKETS_LIST_QUERY_PREFIX,
      });
      const detailKey = queryKeys.tickets.detail(id);
      const previousDetail = queryClient.getQueryData<TicketOut>(detailKey);
      const nowIso = new Date().toISOString();

      queryClient.setQueriesData<TicketListResponse>(
        { queryKey: TICKETS_LIST_QUERY_PREFIX },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((item) =>
              item.id === id
                ? {
                    ...item,
                    status: payload.status,
                    assigned_to: payload.assigned_to !== undefined ? payload.assigned_to : item.assigned_to,
                    updated_at: nowIso,
                  }
                : item,
            ),
          };
        },
      );

      if (previousDetail) {
        queryClient.setQueryData<TicketOut>(detailKey, {
          ...previousDetail,
          status: payload.status,
          assigned_to: payload.assigned_to !== undefined ? payload.assigned_to : previousDetail.assigned_to,
          updated_at: nowIso,
        });
      }

      return { previousLists, previousDetail };
    },
    onError: (_err, vars, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousDetail !== undefined) {
        queryClient.setQueryData(queryKeys.tickets.detail(vars.id), context.previousDetail);
      }
    },
    onSuccess: (updatedTicket, vars) => {
      queryClient.setQueryData(queryKeys.tickets.detail(vars.id), updatedTicket);
      queryClient.invalidateQueries({ queryKey: queryKeys.tickets.detail(vars.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.stats.overview });
      queryClient.invalidateQueries({ queryKey: queryKeys.stats.aspects });
      queryClient.invalidateQueries({ queryKey: queryKeys.health });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tickets.all });
    },
  });
}

// ==============================================================================
// Storefront Hooks (DIP via useServices().storefront)
// ==============================================================================
export function useCategories() {
  const { storefront } = useServices();
  return useQuery<CategoryOut[]>({
    queryKey: queryKeys.store.categories,
    queryFn: () => storefront.listCategories(),
    staleTime: 60_000 * 5,
  });
}

export function useProducts(filters: ProductListQuery = {}) {
  const { storefront } = useServices();
  return useQuery<ProductListResponse>({
    queryKey: queryKeys.store.products(filters),
    queryFn: () => storefront.listProducts(filters),
    staleTime: 10_000,
  });
}

export function useProductDetail(slug: string, filters: ProductDetailQuery = {}) {
  const { storefront } = useServices();
  return useQuery<ProductDetailResponse>({
    queryKey: queryKeys.store.productDetail(slug, filters),
    queryFn: () => storefront.getProductDetail(slug, filters),
    enabled: Boolean(slug),
  });
}

export function useSubmitReview(slug: string) {
  const { storefront } = useServices();
  const queryClient = useQueryClient();
  return useMutation<ReviewCreateResponse, Error, ReviewCreateIn>({
    mutationFn: (payload) => storefront.submitReview(slug, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["store", "product", slug] });
      queryClient.invalidateQueries({ queryKey: ["store", "products"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.store.categories });
      queryClient.invalidateQueries({ queryKey: queryKeys.tickets.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stats.overview });
      queryClient.invalidateQueries({ queryKey: queryKeys.stats.aspects });
      queryClient.invalidateQueries({ queryKey: queryKeys.health });
    },
  });
}
