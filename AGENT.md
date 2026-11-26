# Ticket Triage System (ABSA): Quy chuẩn Chung

Hệ thống thương mại điện tử **TriageTech Storefront** kết hợp phân tích cảm xúc theo khía cạnh (**ABSA**) cho phản hồi khách hàng tiếng Anh, chấm điểm ưu tiên minh bạch (`0–100`) và đẩy ticket khẩn cấp lên đầu hàng đợi xử lý của quản trị viên. Hỗ trợ chạy trọn gói trên máy (Local / Docker Compose) và triển khai Cloud `\$0/tháng` (Vercel + Render Free + Neon PostgreSQL + Model Worker).

## Cấu trúc thư mục
- `ticket-triage-be/` — Python 3.11+, FastAPI, SQLAlchemy 2.x, Clean Architecture (`domain/`, `application/`, `adapters/`, `core/`, `db/`, `api/`), SQLite & Neon PostgreSQL (`psycopg2-binary`).
- `ticket-triage-fe/` — React 18, Vite, TypeScript, pnpm, TailwindCSS, TanStack Query v5, Recharts (Storefront `/` + Admin `/admin/*`).
- `contracts/openapi.json` — Hợp đồng giao tiếp BE-FE sinh từ FastAPI OpenAPI.
- `docs/` — Tài liệu quản lý & kỹ thuật (`start.md`, `DEPLOY.md`, `Backend-Plan.md`, `Frontend-Plan.md`, `Project-Charter-Ticket-Triage-System.md`, `WBS-Ticket-Triage-System.md`, ...).
- `render.yaml`, `docker.yaml`, `docker-compose.prod.yml`, `neon.ts` — Cấu hình hạ tầng & triển khai.

## Pipeline toàn trình
`Storefront Review / Admin Sandbox` → `preprocess` (normalizer, English guard, keyword prefilter) → `ABSA Model` (`ZeroShotNliModel` / `HttpSentimentModel` / `MockSentimentModel`) → `Priority Engine` (`0–100`, rule-based Worst-Aspect-Wins + breakdown) → `Max-Heap Queue (heapq)` + DB (`SQLite` / `Neon PostgreSQL`) → `Storefront Insights (100% AI ABSA: satisfaction_rate + Top #1·#2·#3 Bayesian)` & `Admin Triage Portal`.

## Phạm vi mô hình (3 tầng)
1. **LÕI (Must Have):** Phát hiện khía cạnh liên quan qua `keyword_prefilter` (`aspects.yaml`) và phân loại cảm xúc 3 lớp (`negative`, `neutral`, `positive`). Khía cạnh không có tín hiệu không đưa vào đầu ra.
2. **DỰ PHÒNG (Luôn chạy được):** Chế độ văn bản tổng thể (`MODEL_TASK=document`) trả `AbsaResult` với `aspects` rỗng, hoặc `MockSentimentModel` (`MODEL_NAME=mock`) / `INFER_FALLBACK_TO_MOCK=true`.
3. **MỞ RỘNG:** ABTE trích xuất cụm từ chứng cứ (`ENABLE_ABTE=true`), và tách suy luận AI sang worker độc lập (`MODEL_NAME=remote` + `ticket_triage.api.model_worker:app`).

## Quy tắc xuyên suốt
1. **Backend là nguồn sự thật của schema.** Khi đổi schema API, cập nhật `contracts/openapi.json` và chạy `pnpm --dir ticket-triage-fe run gen-api` (`src/api/generated.ts`).
2. **Taxonomy duy nhất:** Nằm tại `ticket-triage-be/configs/aspects.yaml`; FE lấy động qua `GET /api/v1/meta/aspects`, không hard-code.
3. **Phân tách Storefront & Admin:**
   - Storefront (`/`, `/products/:slug`): Đánh giá 100% bằng AI ABSA qua tỷ lệ hài lòng tổng thể (`satisfaction_rate`), xếp hạng khía cạnh Top `#1 · #2 · #3` (Bayesian) và chip khía cạnh/cảm xúc nhẹ trên mỗi bình luận; ẩn `ticket_id`, `priority_level` và cờ duyệt tay khỏi Storefront.
   - Admin Portal (`/admin/*`): Yêu cầu JWT role `admin` (`customer` chỉ gửi đánh giá/tạo ticket qua Storefront, bị chặn `403` khỏi `/admin/*` và `/api/v1/tickets`).
4. **Trạng thái ticket:** `new` → `assigned` → `in_progress` → `resolved` (hỗ trợ mở lại `resolved` → `new`), kiểm soát bởi `StateManager`.
5. **Ngưỡng ưu tiên:** `CRITICAL` ($\ge 70.0$, Đỏ), `MEDIUM` ($30.0 - 69.9$, Vàng), `LOW` ($< 30.0$, Xanh).
6. **Priority Engine là rule-based có chủ đích** (trọng số & luật nằm trong `configs/*.yaml`), tuyệt đối không thay bằng ML hộp đen.
7. **Phạm vi ngôn ngữ:** Chuyên biệt tiếng Anh (`en`). Ngoại ngữ khác gắn cờ `needs_manual_review = True`, điểm sàn `50.0` (`MEDIUM`), bỏ qua NLI.
8. **Không commit:** Dữ liệu lớn, checkpoint model (`*.pt`, `*.bin`, `*.safetensors`), file `*.db`, `.env`, `.env.local`, `.neon`, `node_modules/`, `.venv/`, `__pycache__/`.
9. **Nguồn dữ liệu mẫu:** Bộ hạt giống Storefront (`ticket-triage-be/seeds/mabsa_store_seed.json`, 8 sản phẩm & 82 đánh giá) được trích lọc từ dữ liệu nghiên cứu công khai tiếng Anh (M-ABSA) và dữ liệu mô phỏng phục vụ đồ án.

## Docker & Triển khai Cloud
- **Chạy Docker Compose ở máy / VPS**:
  - `make up` (dev, hot reload qua `docker.yaml`), `make prod-up` / `docker compose -f docker-compose.prod.yml up --build -d` (production với Nginx cổng `8080` + Backend `8000`), `make reset-db` (xóa volume SQLite).
  - Mọi lệnh hỗ trợ trong Docker: `make seed`, `make test`, `make lint`, `make gen-api`, `make verify`.
  - Không đóng gói dữ liệu, checkpoint `models/`, hay `.env` vào image Docker (`ticket-triage-be/Dockerfile`); weights `ticket-triage-be/models` được mount volume `/app/models` lúc chạy.
  - Huấn luyện/tinh chỉnh model chạy ngoài Docker (GPU/Colab); Docker chỉ dùng cho suy luận hoặc chạy nhẹ không cần GPU (`INSTALL_ML=false`).
- **Tách biến môi trường (`.env`) & Cloud \$0/tháng**:
  - Tách riêng 3 file `.env` (không để root đè cấu hình local):
    - `ticket-triage-be/.env`: Biến Backend (`DB_URL` hoặc `DATABASE_URL*`, `MODEL_NAME`, `MODEL_PATH`, `INFER_*`, `JWT_*`, `CORS_ORIGINS`).
    - `ticket-triage-fe/.env`: Biến public `VITE_*` (`VITE_USE_MOCK`, `VITE_API_BASE_URL`, `VITE_PROXY_TARGET`).
    - `.env` ở root: **Chỉ dùng khi chạy Docker Compose trên máy/VPS hoặc lưu biến Neon CLI** (`neon deploy`).
  - Khi deploy tách **Render Free (`MODEL_NAME=remote`, ~81 MB RAM)** + **Local DeBERTa Worker (`model_worker:app`, cổng `8001` qua Cloudflare Tunnel)**, dùng `X-Infer-Key` (`INFER_API_KEY`) để bảo vệ `/api/v1/infer`.
  - Thêm biến môi trường hoặc cổng mới phải cập nhật `.env.example` tương ứng, `docker.yaml`, `docker-compose.prod.yml`, `render.yaml` và `docs/DEPLOY.md`.

## Quy trình Git & Kiểm tra trước khi báo xong
- Nhánh: `feat/<module>-<mô-tả>`, `fix/...`, `docs/...`. Không push thẳng vào `main` hay `dev`.
- Commit theo Conventional Commits (`core`, `api`, `db`, `web`, `docs`, `ci`, `infra`).
- CI (`.github/workflows/ci.yml`): Tự chạy `ruff check .`, `pytest -v`, `pnpm run check`, `pnpm run test`.
- Quick Paths & Commands:
  - Python Virtualenv: `ticket-triage-be/.venv/Scripts/python.exe`
  - Backend lint: `ticket-triage-be/.venv/Scripts/ruff.exe check ticket-triage-be`
  - Backend test: `ticket-triage-be/.venv/Scripts/pytest.exe ticket-triage-be/tests -v`
  - Backend E2E: `ticket-triage-be/.venv/Scripts/python.exe ticket-triage-be/scripts/verify_system.py`
  - Frontend check/test/build: `pnpm --dir ticket-triage-fe run check`, `pnpm --dir ticket-triage-fe run test`, `npm run build`
