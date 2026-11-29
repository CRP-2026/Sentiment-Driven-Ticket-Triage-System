# Kế hoạch Chi tiết Cấu trúc Backend, Kiến trúc Clean Architecture & Triển khai Hybrid

> **Dự án:** `TICKET-TRIAGE-01` — Sentiment-Driven Ticket Triage & Storefront System  
> **Thư mục phân tích:** `ticket-triage-be/`  
> **Cập nhật:** 30/11/2026 | **Phiên bản:** Version 4.0 (Clean Architecture SOLID-DIP, Storefront + JWT RBAC, Neon PostgreSQL & Remote Model Worker)

---

## 1. TỔNG QUAN KIẾN TRÚC BACKEND

Backend được thiết kế theo **Clean Architecture (SOLID-DIP)**: tầng lõi nghiệp vụ (`domain/`, `core/`, `application/`) chỉ phụ thuộc vào **Protocol Ports** (`domain/ports/*`) và hoàn toàn tách biệt khỏi hạ tầng (`adapters/`, `db/`, `api/`). Composition Root duy nhất nằm tại `api/container.py` (`AppContainer.from_settings()`).

```mermaid
graph TD
    Client["Storefront FE / Admin Portal / API Client"] -->|REST JSON| API["Tầng API: routers (auth, store, tickets, stats, meta, health, infer)"]
    API --> DI["Container & Dependencies (AppContainer)"]
    DI --> App["Tầng Application: AuthService, CatalogService, ReviewService, TriageService, SeedService"]
    App --> Ports["Domain Ports & Entities (domain/ports/*)"]
    Ports -.->|Local| LocalAdapters["SqlAlchemyRepos, PBKDF2, PyJWT, LocalStorage, LocalTriageGateway"]
    Ports -.->|Cloud / Split| CloudAdapters["CloudinaryStorage, HttpTriageGateway, HttpSentimentModel"]
    App --> Core["Tầng Core Thuần túy: Preprocessing, ABSA, PriorityEngine, Max-Heap, FSM"]
    App --> DB[("SQLite WAL / Neon PostgreSQL (Pooled + Unpooled DDL)")]
    CloudAdapters -->|HTTPS + X-Infer-Key| Worker["Local Model Worker (model_worker.py -> DeBERTa-v3)"]
```

### Bảng tóm tắt mức độ sẵn sàng

| Phân hệ / Tầng chức năng | Mức độ sẵn sàng | Đánh giá & Khả năng vận hành |
| :--- | :---: | :--- |
| **Domain & DIP Ports (`domain/*`)** | **100% Production-ready** | Thuần Python: `entities.py`, `exceptions.py`, `validators.py` (chặn rỗng/HTML/DoS `[3, 5000]`), 5 nhóm Protocol (`repositories`, `security`, `seeding`, `storage`, `triage`). |
| **Cấu hình nghiệp vụ (`configs/*.yaml`)** | **100% Production-ready** | Single Source of Truth cho 5 khía cạnh (`aspects.yaml`), mẫu giả thuyết NLI (`aspect_hypotheses.yaml`), và bảng trọng số/luật ưu tiên (`priority_rules.yaml`). |
| **Tiền xử lý & Kiểm duyệt (`core/preprocessing/*`)** | **100% Production-ready** | Chuẩn hóa Unicode NFC, ẩn PII, giữ nguyên CAPS/`!`/`?`, chặn ngoại ngữ (`langdetect`), và `keyword_prefilter` thu hẹp khía cạnh ứng viên. |
| **Động cơ phân hạng & Hàng đợi (`core/priority/*`, `core/queue/*`)** | **100% Production-ready** | Công thức Worst-Aspect-Wins (`0.0–100.0`), xử lý phủ định/đã giải quyết, `PriorityBreakdown`, Max-Heap `heapq` (`RLock`, FIFO tie-break), FSM 4 trạng thái (`StateManager`). |
| **Application Services (`application/*`)** | **100% Production-ready** | `AuthService`, `CatalogService`, `ReviewService`, `TriageService`, `SeedService` (M-ABSA idempotent), `aspect_insights.py` (100% AI ABSA: `satisfaction_rate` + Bayesian Top `#1·#2·#3`). |
| **Adapters & Lưu trữ (`adapters/*`, `db/*`)** | **100% Production-ready** | 7 bảng ORM SQLAlchemy 2.x; hỗ trợ cả **SQLite WAL** lẫn **Neon PostgreSQL** (`pool_pre_ping=True`, `pool_recycle=300`, `create_migration_engine()` dùng `DATABASE_URL_UNPOOLED` cho DDL); Cloudinary/Local storage; `HttpTriageGateway`; `HttpSentimentModel`. |
| **AI Model (`core/sentiment/*` + `model_worker.py`)** | **Production + Hybrid** | Hỗ trợ `deberta` / `baseline` (`ZeroShotNliModel` + ABTE `terms`), `mock` (`MockSentimentModel`), và `remote` (`HttpSentimentModel` gọi `model_worker:app` qua `/api/v1/infer`). |

---

## 2. CHI TIẾT CẤU TRÚC THƯ MỤC & MODULE BACKEND

### 2.1. Thư mục gốc `ticket-triage-be/`

| Tệp tin | Vai trò & Nội dung chính |
| :--- | :--- |
| [requirements.txt](../ticket-triage-be/requirements.txt) | Thư viện runtime nhẹ cho Cloud/Render (`fastapi`, `uvicorn`, `sqlalchemy`, `pydantic`, `pydantic-settings`, `langdetect`, `pyyaml`, `python-multipart`, `httpx`, `PyJWT`, `psycopg2-binary`). **Không chứa `torch`/`transformers`** (~81 MB RAM runtime). |
| [requirements-dev.txt](../ticket-triage-be/requirements-dev.txt) | Kế thừa `requirements.txt` + `pytest`, `pytest-cov`, `ruff`. |
| [requirements-ml.txt](../ticket-triage-be/requirements-ml.txt) | Thư viện AI cục bộ / GPU (`torch`, `transformers`, `accelerate`, `sentencepiece`, `protobuf`, ...). |
| [pyproject.toml](../ticket-triage-be/pyproject.toml) | Metadata gói `ticket-triage`, cấu hình `ruff` và `pytest`. |
| [Dockerfile](../ticket-triage-be/Dockerfile) | Python 3.11-slim, hỗ trợ `ARG INSTALL_ML=false\|true`; không copy `.env` hay `models/` vào image. |
| [.env.example](../ticket-triage-be/.env.example) | Mẫu env riêng cho BE: `DB_URL`, `DATABASE_URL*`, `MODEL_*`, `INFER_*`, `JWT_*`, `CORS_ORIGINS`, `TRIAGE_*`, `CLOUDINARY_*`, `WATCH_*`. |

---

### 2.2. Tầng Domain (`src/ticket_triage/domain/`) & Core (`src/ticket_triage/core/`)

*   **`domain/`**:
    *   `entities.py`: Immutable dataclasses cho User (`customer`/`admin`), Category, Product, Review, AspectObservation, TriageDispatchRequest/Result.
    *   `exceptions.py`: `DomainError`, `AuthenticationError` (401), `AuthorizationError` (403), `EntityNotFoundError` (404), `ConflictError` (409), `ValidationDomainError` (422).
    *   `validators.py`: `validate_text_content()` chuẩn hóa và chặn input rỗng/HTML/toàn dấu câu/DoS (`[3, 5000]` ký tự).
    *   `ports/`: `repositories.py`, `security.py`, `seeding.py`, `storage.py`, `triage.py` (`SentimentAnalyzerPort`, `PriorityQueuePort`, `TriageGatewayPort`).
*   **`core/`** *(100% Pure Logic — không import FastAPI/SQLAlchemy)*:
    *   `taxonomy.py`: Quản trị danh mục khía cạnh và trọng số từ `aspects.yaml`.
    *   `preprocessing/`: `normalizer.py`, `lang_validator.py` (English-only boundary), `keyword_prefilter.py`, `pipeline.py`.
    *   `sentiment/`:
        *   `base.py`: `SentimentResult`, `AspectSentiment`, `AbsaResult`, `BaseSentimentModel`.
        *   `mock.py`: `MockSentimentModel` (heuristic deterministic phục vụ dev/test/fallback).
        *   `baseline.py`: `ZeroShotNliModel` hỗ trợ `deberta` / `baseline`, `MODEL_TASK=absa|document`, local checkpoint hoặc Hugging Face Hub.
        *   `abte.py`: Trích xuất cụm từ chứng cứ `terms` khi `ENABLE_ABTE=true`.
    *   `priority/`: `intensity_extractor.py`, `priority_engine.py` (Worst-Aspect-Wins $0-100$, ngưỡng `CRITICAL >= 70.0`, `MEDIUM >= 30.0`, `LOW < 30.0`, kèm `PriorityBreakdown` giải trình).
    *   `queue/`: `priority_queue.py` (`TicketPriorityQueue` Max-Heap + `RLock` + FIFO tie-break) và `state_manager.py` (FSM 4 trạng thái).

---

### 2.3. Tầng Application (`src/ticket_triage/application/`)

*   `auth_service.py`: Đăng ký khách hàng, đăng nhập kiểm tra PBKDF2 hash, cấp & giải mã JWT (`customer`/`admin`).
*   `catalog_service.py`: Truy vấn danh mục, sản phẩm theo slug/category, upload ảnh qua `ImageStoragePort`, tổng hợp insights Storefront.
*   `aspect_insights.py`: Tính `satisfaction_rate` và xếp hạng Bayesian Top `#1 · #2 · #3` khía cạnh theo điểm hài lòng 100% từ AI ABSA.
*   `review_service.py`: Tiếp nhận bình luận sản phẩm của khách hàng, gọi `TriageGatewayPort` (local hoặc remote HTTP), lưu `ProductReview` + `ProductReviewAspect`.
*   `triage_service.py`: Điều phối `preprocess` $\rightarrow$ `SentimentAnalyzerPort.predict()` $\rightarrow$ `calculate_priority()` $\rightarrow$ DB + `PriorityQueue`.
*   `seed_service.py`: Nạp idempotent dữ liệu Storefront & M-ABSA (`seeds/mabsa_store_seed.json`: 3 danh mục, 8 sản phẩm, 5 users, 82 đánh giá + 82 tickets).

---

### 2.4. Tầng Adapters (`src/ticket_triage/adapters/`) & Database (`src/ticket_triage/db/`)

*   `adapters/persistence/sqlalchemy_repos.py`: Triển khai `TicketRepositoryPort`, `UserRepositoryPort`, `CatalogRepositoryPort`, `ReviewRepositoryPort`.
*   `adapters/security/`: `pbkdf2_hasher.py` (`Pbkdf2PasswordHasher`), `jwt_provider.py` (`PyJwtTokenProvider`).
*   `adapters/storage/`: `cloudinary_storage.py` (ký upload + tối ưu URL `f_auto,q_auto`) và `local_storage.py` (SVG/local fallback an toàn chống path traversal).
*   `adapters/seeding/`: `json_seed_source.py`, `mabsa_parser.py`, `mabsa_seed_source.py`, `sqlalchemy_seed_repo.py`.
*   `adapters/triage/`: `local_gateway.py` (`LocalTriageGateway`) và `http_gateway.py` (`HttpTriageGateway` khi tách Storefront và Triage thành 2 microservice).
*   `adapters/sentiment/http_model.py`: **`HttpSentimentModel`** gọi `POST /api/v1/infer` kèm header `X-Infer-Key` và tùy chọn `INFER_FALLBACK_TO_MOCK`.
*   `db/models.py`: 7 bảng quan hệ SQLAlchemy 2.x (`users`, `categories`, `products`, `product_reviews`, `product_review_aspects`, `tickets`, `ticket_aspects`).
*   `db/session.py` & `db/init_db.py`: Tự chọn SQLite (WAL mode + `PRAGMA foreign_keys=ON`) hoặc PostgreSQL (`pool_pre_ping=True`, `pool_recycle=300`), và `create_migration_engine()` dùng `DATABASE_URL_UNPOOLED` riêng cho bước DDL `init_db()`.

---

### 2.5. Tầng API, Settings & Model Worker (`src/ticket_triage/`)

*   [settings.py](../ticket-triage-be/src/ticket_triage/settings.py): Chỉ nạp `ticket-triage-be/.env` và `os.environ`; có `_read_neon_urls_from_root()` chỉ đọc dự phòng `DATABASE_URL` / `DATABASE_URL_UNPOOLED` từ root `.env(.local)` khi BE chưa đặt `DB_URL`, đồng thời tự chuẩn hóa `postgres://` / `postgresql://` $\rightarrow$ `postgresql+psycopg2://`.
*   `api/container.py` & `api/dependencies.py`: Composition Root (`AppContainer`) và FastAPI DI (`get_current_user`, `get_current_admin`).
*   `api/model_loader.py`: Chia sẻ `resolve_nli_model_source` và `build_sentiment_model_from_settings` (`mock` | `remote` | `deberta` | `baseline`).
*   `api/main.py`: Entrypoint chính (`uvicorn ticket_triage.api.main:app`), bật `init_db()`, `AUTO_SEED_DEMO`, nạp model, reload `TicketPriorityQueue`, gắn 7 router dưới `/api/v1`:
    *   `health.py` (`GET /api/v1/health`)
    *   `meta.py` (`GET /api/v1/meta/aspects`)
    *   `auth.py` (`POST /register`, `/login`, `GET /me`)
    *   `store.py` (`GET /categories`, `GET /products`, `GET /products/{slug}`, `POST /products/{slug}/reviews`, `POST /uploads/image`)
    *   `tickets.py` (`POST /tickets`, `GET /tickets`, `GET /tickets/{id}`, `PATCH /tickets/{id}/status`)
    *   `stats.py` (`GET /stats/overview`, `GET /stats/aspects`)
    *   `infer.py` (`POST /infer` — bảo vệ bằng `X-Infer-Key` hoặc Admin JWT)
*   `api/model_worker.py`: App ASGI siêu gọn (`uvicorn ticket_triage.api.model_worker:app --port 8001`) chạy riêng model AI trên máy cá nhân, **không kết nối DB**, phục vụ `/api/v1/health` và `/api/v1/infer` cho Render Cloud Backend gọi về qua Cloudflare Tunnel.

---

### 2.6. Bộ Kiểm thử Tự động (`tests/` — 88 tests pass)

*   `test_preprocessing.py`, `test_priority_engine.py`, `test_queue.py`, `test_sqlite_crud.py`, `test_state_manager.py`
*   `test_model_loading.py`, `test_api_tickets.py`, `test_end_to_end_pipeline.py`, `test_regression_issues.py`
*   `test_dip_architecture.py`: Kiểm chứng Ports/Fakes, PBKDF2/PyJWT, Cloudinary/Local Storage, `HttpTriageGateway`.
*   `test_auth_and_store_api.py`: RBAC (`401`/`403`/`200`), Storefront reviews $\rightarrow$ Admin Inbox provenance, legacy SQLite upgrade.
*   `test_aspect_insights.py` & `test_mabsa_seed.py`: Kiểm chứng Bayesian Top `#1·#2·#3`, seed M-ABSA idempotent.
*   `test_remote_inference.py`: Kiểm chứng `HttpSentimentModel`, `fallback_to_mock`, bảo mật `/api/v1/infer` và round-trip với `model_worker`.

---

## 3. CÁC CHẾ ĐỘ VẬN HÀNH MODEL AI

| Chế độ | `MODEL_NAME` | Thư viện cần cài | Nơi dùng phù hợp |
| :--- | :---: | :--- | :--- |
| **Local AI thật** | `deberta` / `baseline` | `requirements-dev.txt` + `requirements-ml.txt` | Máy cá nhân / Docker (`INSTALL_ML=true`) / Model Worker |
| **Cloud BE nhẹ gọi về máy** | `remote` | Chỉ `requirements.txt` (~81 MB RAM) | Render Free ([render.yaml](../render.yaml)) gọi tới `model_worker` qua `INFER_API_URL` |
| **Demo / Fallback nhẹ** | `mock` | Chỉ `requirements.txt` | Test nhanh, CI không GPU, hoặc fallback khi worker tắt |
