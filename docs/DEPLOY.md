# Hướng dẫn Triển khai Miễn phí (\$0/tháng) — Tech Storefront & AI ABSA Triage

Tài liệu này hướng dẫn triển khai toàn bộ hệ thống **TriageTech** (Storefront `/` + Admin Triage `/admin` + AI DeBERTa-v3 ABSA) lên hạ tầng Cloud miễn phí **\$0/tháng**, cách quản lý biến môi trường (`.env`) chuẩn giữa Root / Backend / Frontend, và cách chạy tự host bằng Docker Compose.

---

## Kiến trúc Triển khai Đề xuất (\$0/tháng)

| Thành phần | Dịch vụ miễn phí đề xuất | Gói Free Tier | Vai trò |
| :--- | :--- | :--- | :--- |
| **Frontend (React + Vite)** | **Vercel** *(hoặc Cloudflare Pages)* | 100 GB bandwidth / tháng (\$0) | Phục vụ Storefront `/`, `/products/:slug`, `/login`, `/admin/*` |
| **Backend nhẹ (Cách 2 — khuyên dùng cho \$0)** | **Render Free (`render.yaml`)** | **512 MB RAM (\$0)** | Chạy FastAPI Storefront + Admin + Priority Engine (~81 MB RAM, không cài PyTorch), gọi model từ xa |
| **AI Model Worker (DeBERTa-v3 NLI)** | **Máy cá nhân + Cloudflare Tunnel** *(hoặc Hugging Face PRO Docker 16 GB RAM)* | **\$0** | Chạy `ticket_triage.api.model_worker:app` (`POST /api/v1/infer`), không cần nối DB |
| **Cơ sở dữ liệu** | **Neon PostgreSQL** | 0.5 GB storage, auto-scale (\$0) | Lưu Users, Catalog, Product Reviews, Tickets (`pool_pre_ping=True`, `pool_recycle=300`) |
| **Lưu trữ ảnh sản phẩm** | **Cloudinary Free** | 25 credits/tháng (\$0) | Lưu & tối ưu ảnh (`f_auto,q_auto`) qua `ImageStoragePort` *(tùy chọn)* |

> [!NOTE]
> `ticket-triage-be/models/model.safetensors` là 351.78 MB (FP16), nhưng khi PyTorch + Transformers nạp lên CPU ở FP32 thực tế đo được tốn **~853 MB Working Set** nên vượt giới hạn 512 MB của Render Free. Vì vậy repo hỗ trợ sẵn chế độ **`MODEL_NAME=remote`** (`render.yaml`): Render chỉ dùng ~81 MB RAM để phục vụ toàn bộ Web/Admin/DB, còn suy luận DeBERTa gọi qua HTTPS tới **`model_worker`** trên máy bạn. (Hugging Face Spaces hiện yêu cầu gói PRO mới tạo được Docker/`cpu-basic`.)

---

## Quy ước Biến môi trường (`.env`) & Thứ tự ưu tiên

Repo tách rõ 3 phạm vi cấu hình để tránh ghi đè chéo giữa Local, Docker Compose và Cloud:

| File mẫu | Phạm vi sử dụng | Nơi áp dụng |
| :--- | :--- | :--- |
| `.env.example` *(root)* | **Chỉ dùng ở máy / VPS** cho Docker Compose & Neon CLI (`neon deploy` ghi `DATABASE_URL*`, `NEON_*` vào root `.env`) | Local Docker Compose / Dev host |
| `ticket-triage-be/.env.example` | **Chỉ chứa biến Backend** (`DB_URL`, `DATABASE_URL*`, `MODEL_*`, `JWT_*`, `CORS_ORIGINS`, `CLOUDINARY_*`, `TRIAGE_*`) | Chạy BE trực tiếp ở máy / tham chiếu cho Cloud BE |
| `ticket-triage-fe/.env.example` | **Chỉ chứa biến public `VITE_*`** (`VITE_USE_MOCK`, `VITE_API_BASE_URL`, `VITE_PROXY_TARGET`) | Chạy FE trực tiếp ở máy / tham chiếu cho Vercel |

### Cách Backend nạp cấu hình (`Settings` trong `settings.py`)
1. **Biến môi trường của OS / Container (`os.environ`) luôn có độ ưu tiên cao nhất** (Cloud Variables & Secrets hoặc `environment:` trong Docker Compose).
2. **`ticket-triage-be/Dockerfile` không copy file `.env` hay thư mục `models/` vào image** để tránh lộ secrets và phình image.
3. Khi chạy ở máy ngoài Docker, `Settings` đọc **`ticket-triage-be/.env`** và **chỉ fallback lấy `DATABASE_URL` / `DATABASE_URL_UNPOOLED` từ root `.env` (hoặc `.env.local`)** nếu BE chưa khai báo `DB_URL` hoặc `DATABASE_URL`. Mọi biến FE (`VITE_*`) hay biến Docker Compose ở root không làm ảnh hưởng cấu hình BE.
4. Nếu có `DB_URL` đặt tường minh (qua `os.environ` hoặc bỏ comment trong `ticket-triage-be/.env`), BE ưu tiên dùng `DB_URL`; nếu không, BE tự dùng Neon `DATABASE_URL` (hoặc SQLite cục bộ nếu chưa cấu hình Postgres).

---

## Bước 1: Thiết lập Cơ sở dữ liệu Neon PostgreSQL (\$0)

Backend đã tích hợp sẵn driver `psycopg2-binary>=2.9.9` (tự chuẩn hóa `postgres://` và `postgresql://` sang `postgresql+psycopg2://`), `pool_pre_ping=True`, `pool_recycle=300` (tương thích scale-to-zero của Neon) và tách riêng kết nối **pooled** (`DATABASE_URL`) cho query ứng dụng với kết nối **direct/unpooled** (`DATABASE_URL_UNPOOLED`) cho khởi tạo schema (`init_db()`).

### Cách A — Dùng Neon CLI ở thư mục gốc (khuyến nghị)
1. Đăng nhập Neon CLI trên máy:
   ```bash
   pnpm dlx neon@latest login
   ```
2. Khởi tạo/liên kết project (nếu chưa có `.neon` / `neon.ts`):
   ```bash
   pnpm dlx neon@latest init -y --org-id <org-id> --project-id <project-id> --branch production --services postgres
   ```
3. Kéo biến môi trường về root `.env`:
   ```bash
   pnpm dlx neon@latest deploy
   ```
   Lệnh này cấp phát branch `production` và ghi `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_BRANCH`, `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX` vào root `.env`.
4. (Tùy chọn) Nạp sẵn dữ liệu mẫu M-ABSA lên Neon từ máy (hoặc để `AUTO_SEED_DEMO=true` tự nạp khi app boot lần đầu):
   ```bash
   ticket-triage-be/.venv/Scripts/python.exe ticket-triage-be/scripts/seed_demo_data.py
   ```

### Cách B — Lấy chuỗi kết nối thủ công từ Neon Console
1. Tạo Project tại [neon.tech](https://neon.tech) (chọn Region gần người dùng, ví dụ Singapore `ap-southeast-1`).
2. Copy **2 chuỗi kết nối**:
   - **Pooled connection** (hostname có `-pooler`) -> gán cho `DATABASE_URL`.
   - **Direct / Unpooled connection** (không có `-pooler`) -> gán cho `DATABASE_URL_UNPOOLED`.

---

## Bước 2: Tạo Cloudinary Free (Tùy chọn — \$0)

> Bỏ qua bước này nếu chỉ dùng bộ 8 ảnh SVG cục bộ có sẵn (`/images/products/*.svg`).

1. Tạo tài khoản tại [cloudinary.com](https://cloudinary.com).
2. Vào **Dashboard** lấy 3 thông số:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
3. Admin có thể upload ảnh sản phẩm mới qua `POST /api/v1/store/uploads/image`.

---

## Bước 3A (Khuyên dùng — \$0/tháng): Backend trên Render Free + Model DeBERTa trên máy bạn

Kiến trúc này dùng sẵn [render.yaml](file:///d:/Learning/Sentiment-Driven-Ticket-Triage-System/render.yaml): Render chỉ cài `requirements.txt` (không cài `torch`/`transformers`, tiêu thụ ~81 MB RAM), còn máy bạn chạy riêng `model_worker:app` (không cần mở kết nối DB).

### 1. Chạy Model Worker trên máy của bạn
Đặt `INFER_API_KEY` (một chuỗi bí mật tự chọn, vd tạo bằng `openssl rand -hex 24`) trong `ticket-triage-be/.env` với `MODEL_NAME=deberta`, rồi khởi động worker ở cổng `8001`:
```powershell
cd ticket-triage-be
.\.venv\Scripts\uvicorn.exe ticket_triage.api.model_worker:app --host 127.0.0.1 --port 8001
```
Mở một cửa sổ terminal khác để cấp URL HTTPS public bằng Cloudflare Tunnel (miễn phí, không cần mua domain):
```powershell
cloudflared tunnel --url http://127.0.0.1:8001
```
Copy URL `https://<ten-ngau-nhien>.trycloudflare.com` vừa hiện ra.

### 2. Deploy Backend lên Render Free (512 MB RAM)
1. Vào [dashboard.render.com](https://dashboard.render.com) → **New → Blueprint** (chọn repo này để dùng `render.yaml`) hoặc tạo **Web Service** với `Root Directory = ticket-triage-be`, `Build Command = pip install -r requirements.txt && pip install -e . --no-deps`, `Start Command = uvicorn ticket_triage.api.main:app --host 0.0.0.0 --port $PORT`.
2. Khai báo **Environment Variables**:
   - `DATABASE_URL` & `DATABASE_URL_UNPOOLED`: chuỗi Neon PostgreSQL ở Bước 1.
   - `MODEL_NAME`: `remote`
   - `INFER_API_URL`: `https://<ten-ngau-nhien>.trycloudflare.com`
   - `INFER_API_KEY`: đúng chuỗi bí mật bạn đã đặt ở máy local.
   - `INFER_FALLBACK_TO_MOCK`: `true` *(khuyến nghị — nếu máy bạn tắt/đóng tunnel, Storefront & Admin vẫn sống và tự chuyển sang `mock`; đặt `false` nếu muốn báo lỗi rõ khi tunnel tắt)*.
   - `CORS_ORIGINS`: `["https://<ten-app>.vercel.app","http://localhost:5173"]`
   - `AUTO_SEED_DEMO`: `true`, `ENABLE_ABTE`: `true`, `JWT_SECRET_KEY`: chuỗi bí mật mạnh.

> [!TIP]
> Mỗi lần bạn khởi động lại `cloudflared tunnel --url ...` miễn phí (Quick Tunnel), URL `trycloudflare.com` sẽ đổi -> chỉ cần cập nhật lại `INFER_API_URL` trên Render (hoặc dùng Cloudflare Named Tunnel miễn phí nếu muốn giữ cố định 1 URL mãi mãi).

---

## Bước 3B (Tùy chọn PRO): Triển khai trọn gói Backend + DeBERTa lên Hugging Face Spaces (Docker)

1. Tạo **Space mới** trên [huggingface.co/spaces](https://huggingface.co/spaces) với SDK = **Docker**, Hardware = **CPU Basic (16 GB RAM — Free)**.
2. Đưa thư mục `ticket-triage-be/` (hoặc cấu hình Docker Space build `ticket-triage-be/Dockerfile` với `INSTALL_ML=true`).
   - Cổng mặc định của Hugging Face Spaces là **`7860`**:
     - Cách 1: Khai báo `app_port: 8000` trong YAML header của `README.md` trên Space.
     - Cách 2: Chạy `uvicorn ticket_triage.api.main:app --host 0.0.0.0 --port 7860`.
3. **Cách BE tìm & nạp Model AI (`_resolve_nli_model_source`)**:
   - Nấc 1 — **`MODEL_PATH`**: Kiểm tra thư mục trên đĩa (mặc định `./models`, trong Docker là `/app/models`). Chỉ dùng khi tồn tại `config.json`.
   - Nấc 2 — **`MODEL_ID`**: Nếu không có `config.json` tại `MODEL_PATH` (thường gặp khi deploy image từ `Dockerfile`), dùng repo ID ở `MODEL_ID`.
   - Nấc 3 — **Mặc định theo `MODEL_NAME`**: Fallback về repo mặc định (`deberta` -> `MoritzLaurer/deberta-v3-base-zeroshot-v1.1-all-33`).
   > [!WARNING]
   > Vì `ticket-triage-be/Dockerfile` **không** `COPY models/`, khi deploy lên Cloud không kèm weights sẵn trên đĩa bạn **bắt buộc đặt `HF_HUB_OFFLINE=0`** để container tải `MODEL_ID` từ Hugging Face Hub lúc khởi động. Chỉ đặt `HF_HUB_OFFLINE=1` khi bạn đã mount/copy đầy đủ weights vào `MODEL_PATH`.

4. Vào **Space Settings → Variables and secrets**, thêm các biến sau (không cần tạo file `.env` trên Space):

| Biến môi trường | Loại | Giá trị khuyến nghị |
| :--- | :---: | :--- |
| `DATABASE_URL` | Secret | Chuỗi **Pooled** Neon PostgreSQL (`...-pooler...neon.tech/neondb?sslmode=require`) |
| `DATABASE_URL_UNPOOLED` | Secret | Chuỗi **Direct** Neon PostgreSQL *(khuyến nghị cho DDL `init_db()`)* |
| `JWT_SECRET_KEY` | Secret | Chuỗi ngẫu nhiên tối thiểu 32 ký tự (`openssl rand -hex 32`) |
| `JWT_EXPIRE_MINUTES` | Variable | `720` |
| `MODEL_NAME` | Variable | `deberta` *(hoặc `mock` nếu test nhẹ)* |
| `MODEL_ID` | Variable | `MoritzLaurer/deberta-v3-base-zeroshot-v1.1-all-33` |
| `MODEL_TASK` | Variable | `absa` |
| `ENABLE_ABTE` | Variable | `true` *(hoặc `false` nếu chỉ chấm theo aspect cố định)* |
| `HF_HUB_OFFLINE` | Variable | `0` *(khi tải online lúc boot)* hoặc `1` *(nếu đã mount sẵn `MODEL_PATH`)* |
| `AUTO_SEED_DEMO` | Variable | `true` *(tự nạp 8 sản phẩm + 82 đánh giá M-ABSA nếu DB đang trống)* |
| `CORS_ORIGINS` | Variable | `["https://<ten-app>.vercel.app","http://localhost:5173"]` |
| `TRIAGE_GATEWAY_MODE` | Variable | `local` |
| `CLOUDINARY_CLOUD_NAME` | Secret | *(Tùy chọn)* |
| `CLOUDINARY_API_KEY` | Secret | *(Tùy chọn)* |
| `CLOUDINARY_API_SECRET` | Secret | *(Tùy chọn)* |

5. Sau khi Space chuyển sang **Running**, mở `https://<user>-<space>.hf.space/api/v1/health` để xác nhận `"status": "ok"`, `"model_loaded": true` và `"queue_size" >= 0`.

---

## Bước 4: Triển khai Frontend lên Vercel (\$0)

1. Vào [vercel.com](https://vercel.com) → **Add New Project** → chọn repo GitHub này.
2. Cấu hình mục **Build and Deployment**:
   - **Root Directory**: `ticket-triage-fe` *(bắt buộc vì repo là monorepo)*
   - **Framework Preset**: `Vite`
   - **Install Command**: `pnpm install --frozen-lockfile`
   - **Build Command**: `pnpm run build`
   - **Output Directory**: `dist`
   - *(File `ticket-triage-fe/vercel.json` đã cấu hình sẵn SPA rewrite để refresh các route `/products/:slug` và `/admin/*` không bị 404.)*
3. Thêm **Environment Variables** trên Vercel (chỉ các biến `VITE_*` public):
   - `VITE_USE_MOCK`: `false`
   - `VITE_API_BASE_URL`: `https://<user>-<space>.hf.space` *(KHÔNG có dấu `/` ở cuối)*
4. Bấm **Deploy**, sau đó kiểm tra lại `CORS_ORIGINS` ở Backend Space đã chứa domain Vercel chính thức.

---

## Bước 5: Chạy Production bằng Docker Compose (Ở máy hoặc 1 VPS)

Nếu bạn muốn tự host cả Frontend + Backend trên một máy bằng [docker-compose.prod.yml](file:///d:/Learning/Sentiment-Driven-Ticket-Triage-System/docker-compose.prod.yml):

```bash
cp .env.example .env
# Cấu hình trong root .env:
# - Đặt JWT_SECRET_KEY mạnh
# - Dùng Neon: giữ DATABASE_URL & DATABASE_URL_UNPOOLED (bằng neon deploy hoặc dán thủ công) và comment DB_URL
# - Hoặc dùng SQLite volume cục bộ: bỏ comment DB_URL=sqlite:////data/tickets.db
# - Đảm bảo MODEL_PATH=/app/models (đã mount ./ticket-triage-be/models:/app/models:ro) và HF_HUB_OFFLINE=1
docker compose -f docker-compose.prod.yml up --build -d
```

- Web Storefront & Admin chạy qua Nginx reverse proxy tại: `http://localhost:8080`
- Backend API chạy tại: `http://localhost:8000`
- Tài khoản demo sau khi seed (`AUTO_SEED_DEMO=true`):
  - **Admin**: `admin@triage.shop` / `Admin@123`
  - **Khách hàng**: `customer@triage.shop` / `Customer@123`

---

## Tùy chọn mở rộng: Tách thành 2 Microservice (`TRIAGE_GATEWAY_MODE=http`)

Nhờ áp dụng **Dependency Inversion Principle (`TriageGatewayPort`)**, Storefront Service và AI Triage Service không phụ thuộc lẫn nhau qua khóa ngoại DB. Khi muốn tách thành 2 server độc lập:

1. **Service B (AI Triage + Admin Queue)**: chạy `MODEL_NAME=deberta`, trỏ `DATABASE_URL` / `DB_URL` về DB Triage, lấy một JWT Admin (`POST /api/v1/auth/login`).
2. **Service A (Storefront)**: đặt các biến môi trường sau (không cần cài PyTorch trên Service A):
   ```env
   TRIAGE_GATEWAY_MODE=http
   TRIAGE_API_URL=https://triage-service.example.com
   TRIAGE_API_TOKEN=<admin-jwt-token>
   ```
3. Storefront sẽ tự chuyển qua adapter `HttpTriageGateway` để gọi REST `POST /api/v1/tickets` sang Service B mà không phải sửa code nghiệp vụ.
