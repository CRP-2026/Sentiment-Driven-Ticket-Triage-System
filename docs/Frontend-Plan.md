# Kế hoạch Chi tiết Cấu trúc Frontend, Storefront & Admin Triage Portal

> **Dự án:** `TICKET-TRIAGE-01` — Sentiment-Driven Ticket Triage & Storefront System  
> **Thư mục phân tích:** `ticket-triage-fe/`  
> **Cập nhật:** 30/11/2026 | **Phiên bản:** Version 4.0 (Storefront AI ABSA + JWT Auth RBAC + SOLID Services Port + Admin Triage Portal)  
> **Tài liệu liên quan:** [Backend-Plan.md](./Backend-Plan.md), [DEPLOY.md](./DEPLOY.md), [start.md](./start.md)

---

## 1. TỔNG QUAN KIẾN TRÚC FRONTEND

Frontend được xây dựng theo **Single Page Application (SPA)** kết hợp **Dependency Inversion (`services/ports.ts` + `ServiceProvider.tsx`)**: toàn bộ UI (`pages/`, `components/`) chỉ giao tiếp qua Context Services & TanStack Query hooks mà không gọi `fetch` trực tiếp.

```mermaid
graph TD
    User(["Khách hàng / Quản trị viên"]) --> Routes["Routes: Storefront (/ , /products/:slug), Auth (/login), Admin (/admin/*)"]
    Routes --> AuthCtx["AuthProvider (JWT Session + RBAC Guard)"]
    Routes --> Hooks["Hooks & Services (TanStack Query + ServiceProvider)"]
    Hooks -->|VITE_USE_MOCK=false| HttpClient["FetchHttpClient -> VITE_API_BASE_URL/api/v1 (hoặc Vite Proxy /api)"]
    Hooks -->|VITE_USE_MOCK=true| MockSvc["MockServices (Catalog, Store, Tickets, Stats)"]
    HttpClient --> Backend["FastAPI Backend (Local :8000 hoặc Render Cloud)"]
```

### Bảng tóm tắt mức độ sẵn sàng

| Phân hệ / Tầng chức năng | Mức độ sẵn sàng | Đánh giá & Khả năng vận hành |
| :--- | :---: | :--- |
| **Cửa hàng Storefront (`/`, `/products/:slug`)** | **100% Production-ready** | Đánh giá 100% từ AI ABSA: hiển thị danh mục, tìm kiếm, tỷ lệ hài lòng tổng thể, **Top `#1 · #2 · #3`** khía cạnh Bayesian, form gửi đánh giá gọn nhẹ (thông báo cảm ơn dịu, ẩn nội bộ ticket/priority, hiển thị chip khía cạnh/cảm xúc nhẹ). |
| **Đăng nhập & Đăng ký (`/login`)** | **100% Production-ready** | Form đăng nhập/đăng ký, chọn nhanh tài khoản demo (`customer@triage.shop` / `admin@triage.shop`), lưu JWT qua `TokenStoragePort`, chặn customer truy cập `/admin/*` bằng `AdminAccessDeniedPage`. |
| **Admin Hộp thư ưu tiên (`/admin`)** | **100% Production-ready** | Sắp xếp giảm dần theo điểm ưu tiên (chỉ hiển thị ticket thật từ DB), badge nguồn sản phẩm/tác giả, lọc trạng thái/khía cạnh/cảm xúc, modal chi tiết + highlight chứng cứ ABTE + `PriorityBreakdown`, polling 3s. |
| **Admin Kiểm thử trực tiếp (`/admin/tester`)** | **100% Production-ready** | Gửi thử nội dung lên `POST /api/v1/tickets`, đọc `/health` hiển thị trạng thái model (`deberta` / `remote` / `mock` / `Chưa nạp model`). |
| **Admin Thống kê (`/admin/analytics`)** | **100% Production-ready** | 4 thẻ KPI, 2 biểu đồ tròn Recharts, biểu đồ cột xếp chồng Ma trận Khía cạnh × Cảm xúc và biểu đồ tần suất khía cạnh. |
| **Kiểm thử tự động FE (`src/**/*.test.ts(x)`)** | **32/32 tests PASSED** | 7 file Vitest (`format`, `ticketHelpers`, `apiAndMocks`, `servicesAndAuth`, `ticketComponents`, `pages`, `storePages`). |

---

## 2. CHI TIẾT CẤU TRÚC THƯ MỤC & FILE FRONTEND

### 2.1. Thư mục gốc `ticket-triage-fe/`

| Tệp tin | Vai trò & Trách nhiệm |
| :--- | :--- |
| [package.json](../ticket-triage-fe/package.json) | React 18, React Router v6, TanStack Query v5, Lucide Icons, Recharts, TailwindCSS; Vitest, Testing Library, TypeScript, ESLint, `openapi-typescript`. |
| [vite.config.ts](../ticket-triage-fe/vite.config.ts) | Vite Dev Server cổng `5173`, proxy `/api` $\rightarrow$ `VITE_PROXY_TARGET` (mặc định `http://127.0.0.1:8000`). |
| [vercel.json](../ticket-triage-fe/vercel.json) | SPA rewrite `/(.*) -> /index.html` phục vụ deploy miễn phí trên Vercel. |
| [nginx.conf](../ticket-triage-fe/nginx.conf) & [Dockerfile](../ticket-triage-fe/Dockerfile) | Đóng gói Nginx container cho Docker Compose (`ARG VITE_API_BASE_URL=`). |
| [.env.example](../ticket-triage-fe/.env.example) | Biến public FE: `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=`, `VITE_PROXY_TARGET=http://127.0.0.1:8000`. |

### 2.2. Tầng Services, Auth & API (`src/services/`, `src/api/`, `src/lib/`)

*   `src/services/ports.ts` & `src/services/ServiceProvider.tsx`: Định nghĩa các port (`AuthServicePort`, `StoreServicePort`, `TicketServicePort`, `MetaServicePort`, `StatsServicePort`, `HealthServicePort`), tự chọn `HttpServices` hoặc `MockServices` theo `VITE_USE_MOCK`.
*   `src/services/http/fetchHttpClient.ts` & `httpServices.ts`: Chuẩn hóa URL `${VITE_API_BASE_URL}/api/v1` (hoặc `/api/v1` cùng origin), tự đính kèm header `Authorization: Bearer <token>`, xử lý 401/lỗi HTTP thành `ApiError`.
*   `src/services/storage/localStorageToken.ts` & `src/lib/auth.tsx`: Quản lý phiên đăng nhập JWT (`AuthProvider`, `useAuth()`), kiểm tra `user.role === "admin"`.
*   `src/api/`: `generated.ts` (sinh từ `contracts/openapi.json` qua `pnpm run gen-api`), `schema.d.ts`, `client.ts`, `queryKeys.ts`, `hooks.ts` (`useHealth`, `useTickets`, `useUpdateStatus` optimistic update, `useStatsOverview`, `useAspectsStats`, ...).
*   `src/lib/`: `constants.ts`, `ticketHelpers.ts` (FSM transition guard, evidence highlights, Bayesian matrix helpers), `format.ts`, `utils.ts`.

### 2.3. Tầng Layout, Components & Pages (`src/components/`, `src/pages/`)

*   `src/components/layout/`: `AppShell.tsx`, `Navigation.tsx` (sidebar cổng Admin + nút quay lại Cửa hàng + badge trạng thái live/queue).
*   `src/components/tickets/`: `PriorityBadge.tsx`, `AspectChips.tsx`, `StatusSelect.tsx` (khóa bước nhảy FSM sai), `PriorityBreakdown.tsx`, `TicketTable.tsx` (modal qua `createPortal` kèm provenance sản phẩm & chứng cứ).
*   `src/pages/`:
    *   `StorefrontPage.tsx` (`/`): Trang chủ cửa hàng TriageTech, lọc danh mục, tìm kiếm sản phẩm, hiển thị mức độ hài lòng & Top khía cạnh nổi bật từ AI ABSA.
    *   `ProductDetailPage.tsx` (`/products/:slug`): Chi tiết sản phẩm, bảng **Top `#1 · #2 · #3`** khía cạnh Bayesian, danh sách bình luận có chip khía cạnh/cảm xúc nhẹ, và form gửi đánh giá cho khách hàng đã đăng nhập.
    *   `AuthPage.tsx` (`/login`): Giao diện đăng nhập/đăng ký 2 cột cân đối + quick demo fill.
    *   `AdminAccessDeniedPage.tsx`: Chặn tài khoản `customer` hoặc chưa đăng nhập truy cập `/admin/*`.
    *   `InboxPage.tsx` (`/admin`), `TesterPage.tsx` (`/admin/tester`), `AnalyticsPage.tsx` (`/admin/analytics`), `NotFoundPage.tsx`.

### 2.4. Bộ Kiểm thử Tự động (7 files — 32/32 tests pass)

*   `src/lib/format.test.ts` (3 tests)
*   `src/lib/ticketHelpers.test.ts` (8 tests)
*   `src/api/apiAndMocks.test.ts` (3 tests)
*   `src/services/servicesAndAuth.test.ts` (3 tests)
*   `src/components/tickets/ticketComponents.test.tsx` (5 tests)
*   `src/pages/pages.test.tsx` (7 tests)
*   `src/pages/storePages.test.tsx` (3 tests)

---

## 3. CHẠY & TRIỂN KHAI

1. **Local dev:** Cấu hình [ticket-triage-fe/.env](../ticket-triage-fe/.env) (`VITE_USE_MOCK=false`, `VITE_API_BASE_URL=`, `VITE_PROXY_TARGET=http://127.0.0.1:8000`) rồi chạy `pnpm --dir ticket-triage-fe run dev` (`http://localhost:5173`).
2. **Production (Vercel \$0):** Đặt Root Directory là `ticket-triage-fe`, `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=https://<render-service>.onrender.com` rồi **Deploy / Redeploy** (không thêm `/api/v1` ở cuối URL).
3. **Đồng bộ OpenAPI Contract:** Khi BE đổi `schemas.py` / router, xuất lại `contracts/openapi.json` và chạy `pnpm --dir ticket-triage-fe run gen-api`.
