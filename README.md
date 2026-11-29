# TriageTech — Sentiment-Driven Ticket Triage & AI Review Storefront

> **Mã dự án:** `TICKET-TRIAGE-01`
> **Kiến trúc:** Modular Monolith (Clean Architecture / Ports & Adapters — SOLID DIP) hỗ trợ tách Microservice qua `TriageGatewayPort`
> **Mô hình AI:** DeBERTa-v3 Zero-shot NLI (ABSA) + Rule-based Priority Engine + Max-Heap Queue + 4-State FSM

---

## Tổng quan Hệ thống

Hệ thống kết hợp **2 cổng trên cùng một ứng dụng**:

1. **Tech E-Commerce Storefront (`/`, `/products/:slug`, `/login`, `/register`):**
   - Duyệt danh mục (**Điện thoại**, **Laptop**, **Phụ kiện & Thiết bị**), tìm kiếm và sắp xếp sản phẩm.
   - **Đánh giá thuần AI ABSA (Option A — 0% điểm sao giả)**: Hiển thị **Chỉ số hài lòng AI (`% tích cực`)** và bảng **Amazon-style Top `#1 · #2 · #3` Aspect Insights** tính theo Bayesian `(pos + 1) / (total + 2)`, lọc bình luận theo từng khía cạnh và thanh phân bố cảm xúc.
   - **Luồng Review → Admin Triage**: Khách hàng gửi bình luận bình thường trên Storefront; Backend âm thầm chạy **ABSA + Priority Engine**, cập nhật Top `#1 · #2 · #3` ngay lập tức và tạo Ticket liên kết đẩy về hàng đợi Admin.
2. **Admin ABSA Triage Portal (`/admin/inbox`, `/admin/tester`, `/admin/analytics`):**
   - Bảo vệ toàn bộ route `/admin/*` và API `/api/v1/tickets*`, `/api/v1/stats/*` bằng **JWT RBAC (`role === "admin"`)**.
   - Hàng đợi Max-Heap ưu tiên (`CRITICAL ≥ 70`, `MEDIUM 30–69`, `LOW < 30`) kèm nhãn nguồn sản phẩm (`product_name`, `author_name`), giải trình điểm chi tiết (`PriorityBreakdown`), chuyển trạng thái 4 bước (`new → assigned → in_progress → resolved`), trang **Kiểm thử trực tiếp** và **Phân tích thống kê**.

---

## Hướng dẫn Khởi chạy Nhanh

### Cách 1: Chạy Local (Windows / macOS / Linux)

#### 1. Backend (FastAPI + SQLite / PostgreSQL)
```bash
cd ticket-triage-be
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1

pip install -r requirements-dev.txt
pip install -e . --no-deps

# Nạp dữ liệu thật M-ABSA (8 sản phẩm + 82 đánh giá + 5 tài khoản demo)
python scripts/seed_demo_data.py

# Khởi động API server
uvicorn ticket_triage.api.main:app --host 127.0.0.1 --port 8000 --reload
```

#### 2. Frontend (React + Vite + pnpm)
```bash
cd ticket-triage-fe
pnpm install
pnpm run dev
```
Truy cập:
- **Cửa hàng**: `http://localhost:5173/`
- **Cổng Quản trị**: `http://localhost:5173/admin/inbox`

#### Tài khoản Demo mặc định (từ `seeds/mabsa_store_seed.json`)
| Vai trò | Email | Mật khẩu |
| :--- | :--- | :--- |
| **Quản trị viên (`admin`)** | `admin@triage.shop` | `Admin@123` |
| **Khách hàng (`customer`)** | `customer@triage.shop` | `Customer@123` |

---

### Cách 2: Chạy bằng Docker Compose

```bash
# Môi trường Dev (Hot-reload + auto-seed)
make up

# Môi trường Demo / Production (Nginx + Uvicorn không --reload)
make prod-up
```

Xem hướng dẫn triển khai **miễn phí \$0/tháng** (Vercel + Hugging Face Spaces 16 GB RAM + Neon PostgreSQL + Cloudinary) tại [docs/DEPLOY.md](docs/DEPLOY.md).

---

## Lệnh Kiểm thử & Tiện ích

```bash
# Backend lint & pytest
cd ticket-triage-be
ruff check .
pytest -v

# Frontend TypeScript, ESLint, Vitest & Build
cd ticket-triage-fe
pnpm run check
pnpm run test
pnpm run build

# Kiểm thử toàn trình End-to-End (Auth, Storefront, Review -> Admin Queue, FSM)
cd ticket-triage-be
python scripts/verify_system.py
```

| Lệnh `Makefile` | Ý nghĩa |
| :--- | :--- |
| `make up` / `make down` | Khởi chạy / tắt môi trường dev Docker |
| `make prod-up` / `make prod-down` | Chạy / tắt bản production (`docker-compose.prod.yml`) |
| `make seed` | Nạp dữ liệu mẫu M-ABSA vào DB (idempotent) |
| `make gen-api` | Đồng bộ OpenAPI (`contracts/openapi.json`) sang TypeScript |
| `make verify` | Chạy `scripts/verify_system.py` |

---

## Cấu trúc Thư mục Dự án

```text
.
├── ticket-triage-be/
│   ├── src/ticket_triage/
│   │   ├── domain/          # Pure Entities, Exceptions, Validators & DIP Ports (Protocol)
│   │   ├── application/     # Use Cases: Auth, Catalog, Review, AspectInsights, Triage, Seed
│   │   ├── adapters/        # SQLAlchemy Repos, PBKDF2/PyJWT, Cloudinary/Local, Local/HTTP Triage, Seeding
│   │   ├── core/            # DeBERTa-v3 / Mock ABSA, Priority Engine, Max-Heap Queue, FSM
│   │   ├── db/              # ORM Models (tách Bounded Context), Session (SQLite/PostgreSQL)
│   │   └── api/             # Composition Root (container.py), Routers, Schemas, Dependencies
│   ├── configs/             # YAML: aspects.yaml, hypotheses.yaml, priority_rules.yaml
│   ├── seeds/               # Fixture mabsa_store_seed.json (8 SP + 82 reviews thật từ M-ABSA)
│   ├── scripts/             # build_seed_from_mabsa.py, seed_demo_data.py, verify_system.py
│   └── tests/               # Pytest suite (DIP, Insights, Auth/Store API, Seed, Pipeline)
├── ticket-triage-fe/
│   ├── public/images/products/ # 8 ảnh SVG fallback cho sản phẩm
│   └── src/
│       ├── services/        # DIP Ports, FetchHttpClient, LocalStorageToken, HttpServices, MockServices
│       ├── api/             # OpenAPI types (generated.ts, schema.d.ts), queryKeys, DIP hooks
│       ├── lib/             # AuthContext (/auth/me + localStorage), format, ticketHelpers
│       ├── components/      # Layout, Admin Tickets UI
│       └── pages/           # StorefrontPage, ProductDetailPage, AuthPage, Inbox/Tester/Analytics
├── contracts/openapi.json   # Hợp đồng API đồng bộ BE <-> FE
├── docs/                    # Tài liệu kiến trúc & hướng dẫn deploy (DEPLOY.md)
├── docker.yaml              # Docker Compose (Dev)
├── docker-compose.prod.yml  # Docker Compose (Production)
└── Makefile
```
