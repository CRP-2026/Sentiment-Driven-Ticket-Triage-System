# BÁO CÁO THIẾT KẾ KIẾN TRÚC HỆ THỐNG
## Hệ thống phân loại & định tuyến phản hồi khách hàng theo cảm xúc (*Sentiment-Driven Ticket Triage System*)

**Mã dự án:** `TICKET-TRIAGE-01` | **Học phần:** Quản trị dự án phần mềm  
**Giảng viên hướng dẫn:** *Nguyễn Thanh Tuấn*  
**Nhóm thực hiện:** *DogTowFaces*  
**Phiên bản tài liệu:** Version 4.0   
**Ngày cập nhật:** 30/11/2026 (Đồng bộ: Clean Architecture SOLID-DIP, Storefront AI ABSA + JWT RBAC, Neon PostgreSQL & Remote Model Worker)  
**Tình trạng:** Tài liệu thiết kế kỹ thuật chính thức 

---

## 1. TỔNG QUAN BÀI TOÁN & LUẬN CỨ NGHIỆP VỤ

### 1.1. Bối cảnh vận hành & Vấn đề cốt lõi
Trong các trung tâm hỗ trợ khách hàng (Customer Support - CSKH) thương mại điện tử, số lượng yêu cầu hỗ trợ (ticket) phát sinh bằng tiếng Anh mỗi ngày có thể lên tới hàng nghìn lượt qua đa dạng các kênh giao tiếp (email, chat, web form).

Cơ chế tiếp nhận và giải quyết truyền thống vận hành theo nguyên lý **FIFO (First In, First Out)**. Điều này dẫn đến sự cố nghiêm trọng:
- Những khách hàng gặp rủi ro khẩn cấp (khiếu nại lừa đảo, bị trừ tiền hai lần, dọa khởi kiện, hàng thất lạc nhiều tuần) bị xếp hàng sau các câu hỏi tra cứu thông thường.
- Nguy cơ mất khách hàng (churn rate tăng), phát sinh tranh chấp pháp lý và suy giảm uy tín thương hiệu do thời gian phản hồi ban đầu (First Response Time) đối với các ca nghiêm trọng quá chậm.

### 1.2. Giải pháp đề xuất & Triết lý thiết kế
Dự án xây dựng hệ thống tự động tiếp nhận, phân tích khía cạnh cảm xúc và định tuyến thứ tự xử lý ticket CSKH tiếng Anh theo thời gian thực. Hệ thống được tổ chức phân tách thành **2 bài toán kỹ thuật độc lập**:
1. **Bài toán 1 — Phân tích khía cạnh cảm xúc (ABSA Subsystem):** Ứng dụng mô hình học sâu suy luận ngôn ngữ tự nhiên **Zero-shot NLI** để trích xuất đa khía cạnh nghiệp vụ (`Customer Service`, `Shipping`, `Product Quality`, `Refund/Payment`, `General`) và trạng thái cảm xúc tương ứng (`positive`, `negative`, `neutral`) cùng độ tin cậy.
2. **Bài toán 2 — Chấm điểm ưu tiên & Hàng đợi định tuyến (Priority Triage & Queue Subsystem):** Áp dụng công thức tính điểm ưu tiên **Rule-based toán học minh bạch**, hoạt động theo nguyên lý *khía cạnh tiêu cực nghiêm trọng nhất quyết định điểm nền (worst-aspect-wins)*, kết hợp trọng số từ khóa khẩn cấp và cường độ cú pháp câu; sắp xếp tự động qua cấu trúc hàng đợi `heapq`, lưu trữ bền vững trên **SQLite WAL / Neon PostgreSQL** và trực quan hóa trên **React 18 SPA (Storefront + Admin Portal)**.

> [!IMPORTANT]
> **Triết lý cốt lõi của hệ thống:**
> - Mức độ nghiêm trọng của khía cạnh vấn đề là **nền tảng**, sắc thái cảm xúc và từ khóa khẩn cấp đóng vai trò **khuếch đại**. Một khách hàng bình tĩnh báo cáo *"I was charged twice"* có mức ưu tiên cao hơn một khách hàng giận dữ phàn nàn *"The packaging is ugly"*.
> - Tuyệt đối không dùng mô hình học máy hộp đen (Black-box ML) để trực tiếp dự đoán điểm ưu tiên. Bộ chấm điểm phải là **Rule-based minh bạch** với danh sách giải trình (`explanation / reasons`) chi tiết, có thể kiểm toán được bởi nhân viên vận hành và hội đồng đánh giá.
> - Phạm vi ngôn ngữ chuyên biệt: **Chỉ xử lý tiếng Anh (English-only)**. Văn bản phát hiện ngôn ngữ khác sẽ được bộ xác thực ngôn ngữ tự động gắn cờ ngoại lệ `needs_manual_review = True` và chuyển về hàng đợi kiểm tra thủ công.

---

## 2. KIẾN TRÚC TỔNG THỂ & NGUYÊN TẮC PHÂN TÁCH 2 BÀI TOÁN

### 2.1. Sơ đồ luồng toàn trình (End-to-End Pipeline)

```mermaid
flowchart TD
    A[Ticket CSKH tiếng Anh thô\nraw_text] --> B[Module 1: Tiền xử lý & Lọc khía cạnh\nNormalizer + LangValidator + Keyword Pre-filter]
    
    B -->|Phát hiện ngoại ngữ| B1[Gắn cờ needs_manual_review=True\nĐiểm mặc định 50 - Chờ duyệt]
    B -->|Tiếng Anh hợp lệ| C[Bài toán 1: ABSA Subsystem\nZero-shot NLI: distilbart-mnli / deberta-v3]
    
    C -->|AbsaResult: aspects + overall sentiment| D[Bài toán 2: Rule-based Priority Engine\nWorst-Aspect-Wins + Urgency + Intensity]
    B1 --> F[Lưu trữ CSDL SQLite / Neon PostgreSQL\n7 bảng ORM SQLAlchemy 2.x]
    
    D -->|PriorityBreakdown: score 0-100, level, reasons| E[Hàng đợi ưu tiên In-memory\nheapq Priority Queue max-heap]
    
    E --> F
    F --> G[FastAPI Backend REST Endpoints\nauth, store, tickets, stats, meta, health, infer]
    
    G --> H[React 18 SPA Portal\nStorefront + Auth RBAC + Admin Inbox/Tester/Analytics]
```

### 2.2. Nguyên tắc phân tách và Hợp đồng giao tiếp (API Contract)
Để đảm bảo tiến độ triển khai song song theo mô hình Agile/Sprint:
- **Tính độc lập phát triển:** Nhóm phụ trách Bài toán 1 (ABSA Subsystem - Nguyễn Văn Lê Duy) và nhóm phụ trách Bài toán 2 (Priority & Queue & UI - Nguyễn Viết Pháp) làm việc trên hai luồng độc lập thông qua hợp đồng dữ liệu đóng băng `AbsaResult`.
- **Cơ chế hoạt động dự phòng (Mock / Document Fallback):** Bài toán 2 có thể chạy độc lập ngay từ cột mốc M3 bằng `MockSentimentModel` mà không bị chặn bởi quá trình fine-tune mô hình NLI ở Bài toán 1. Trong trường hợp văn bản không phát hiện được khía cạnh hoặc chạy chế độ phân loại cấp văn bản, hệ thống trả về `aspects` rỗng và Priority Engine tự động hạ cấp an toàn về công thức nền.

---

## 3. HỢP ĐỒNG DỮ LIỆU & LƯỢC ĐỒ GIAO TIẾP

### 3.1. Dữ liệu đầu vào (Input Contract)

| Trường dữ liệu | Kiểu | Bắt buộc | Mô tả nghiệp vụ |
| :--- | :---: | :---: | :--- |
| `raw_text` | `string` | **Có** | Nội dung phản hồi khách hàng bằng tiếng Anh (từ email, chat, form). |
| `ticket_id` | `string / UUID` | Không | Mã định danh ticket (nếu không cung cấp, hệ thống tự sinh mã duy nhất). |
| `created_at` | `datetime` | Không | Thời điểm tiếp nhận yêu cầu (mặc định lấy thời gian hiện tại của hệ thống). |

### 3.2. Hợp đồng dữ liệu trung gian giữa 2 bài toán (Frozen Dataclasses)
Theo định nghĩa chuẩn tại kiến trúc lõi backend:

```python
from dataclasses import dataclass
from typing import Literal

Sentiment = Literal["negative", "neutral", "positive"]

@dataclass(frozen=True)
class SentimentResult:
    """Cảm xúc tổng thể của toàn bộ ticket."""
    label: Sentiment
    confidence: float             # Đoạn [0.0, 1.0]

@dataclass(frozen=True)
class AspectSentiment:
    """Khía cạnh phát hiện được kèm trạng thái cảm xúc tương ứng."""
    aspect: str                   # Khóa định danh từ configs/aspects.yaml
    sentiment: Sentiment          # negative | neutral | positive
    confidence: float             # Đoạn [0.0, 1.0]
    terms: tuple[str, ...] = ()   # Cụm từ trích xuất (tùy chọn ABTE)

@dataclass(frozen=True)
class AbsaResult:
    """Đầu ra chuẩn hóa của Bài toán 1 bàn giao cho Bài toán 2."""
    overall: SentimentResult
    aspects: list[AspectSentiment]
```

### 3.3. Dữ liệu đầu ra hệ thống (Output & Breakdown Contract)

| Trường dữ liệu | Kiểu | Mô tả nghiệp vụ |
| :--- | :---: | :--- |
| `priority_score` | `float` | Điểm ưu tiên số học chuẩn hóa trong thang `[0.0, 100.0]`, làm tròn 2 chữ số thập phân. |
| `priority_level` | `string` | Cấp độ ưu tiên: `CRITICAL` (Cao, ≥ 70), `MEDIUM` (Trung bình, 30–69), `LOW` (Thấp, < 30). |
| `dominant_aspect` | `string` | Khía cạnh tiêu cực có trọng số cao nhất chi phối điểm số nền. |
| `needs_manual_review` | `boolean` | Cờ đánh dấu cần nhân viên kiểm tra (khi phát hiện ngoại ngữ hoặc confidence thấp). |
| `low_confidence` | `boolean` | Bật `True` khi độ tin cậy cảm xúc tổng thể < 0.50. |
| `status` | `string` | Trạng thái vòng đời 4 bước: `new` → `assigned` → `in_progress` → `resolved`. |
| `priority_breakdown` | `object` | Bản ghi giải trình chi tiết từng thành phần cấu thành điểm số. |

**Cấu trúc chi tiết của trường `priority_breakdown`:**
```json
{
  "score": 95.0,
  "base": 60.0,
  "urgency_bonus": 30.0,
  "intensity_bonus": 5.0,
  "aspect_bonus": 10.0,
  "reasons": [
    "Cảm xúc tổng thể tiêu cực (1.00): base = 60.0",
    "Từ khóa CRITICAL 'chargeback' ở câu kết: +30.0",
    "Cú pháp câu thể hiện bức xúc (dấu cảm thán liên tiếp '!!!'): +5.0",
    "Khía cạnh nghiêm trọng nhất 'refund_payment' (trọng số 1.0, conf 1.00): +10.00"
  ]
}
```

---

## 4. BÀI TOÁN 1: HỆ THỐNG PHÂN TÍCH KHÍA CẠNH (ABSA SUBSYSTEM)

Phụ trách chính: **Nguyễn Văn Lê Duy (Lead Dev ABSA)** | Kiểm thử & Nghiệm thu: **Nguyễn Phương Thảo (QA)**  
Các gói công việc WBS liên quan: `WBS 1.3.1`, `1.3.2`, `1.3.3`, `1.3.4`, `1.4.1`, `1.4.2`, `1.4.3`, `1.4.4`, `1.4.5`.

### 4.1. Module 1 — Tiền xử lý & Cổng kiểm soát tiếng Anh
Gồm chuỗi 3 công đoạn xử lý tuần tự trước khi đưa văn bản vào mạng nơ-ron:
1. **Chuẩn hóa văn bản (`src/preprocessing/normalizer.py` - WBS 1.3.1):**
   - Chuyển đổi Unicode dạng chuẩn NFC.
   - Loại bỏ mã HTML tags, URLs và các địa chỉ email cá nhân gây nhiễu.
   - Rút gọn chuỗi ký tự lặp quá mức (ví dụ: `baaaaad!!!!` → `bad!`).
   - **Bảo toàn:** Giữ nguyên các ký tự viết hoa (CAPS LOCK), các dấu câu biểu đạt bức xúc (`!`, `?`) và các từ phủ định (`not`, `never`, `no`) phục vụ cho Module Intensity và Urgency.
2. **Xác thực ngôn ngữ tiếng Anh (`core/preprocessing/lang_validator.py` - WBS 1.3.2):**
   - Sử dụng thư viện `langdetect` để kiểm tra ngôn ngữ.
   - Nếu kết quả là tiếng Anh (`en`) hoặc chuỗi quá ngắn/ASCII (fallback an toàn): Tiếp tục chuyển vào pipeline ABSA.
   - Nếu phát hiện ngôn ngữ khác (tiếng Việt, tiếng Pháp, Tây Ban Nha...) hoặc không xác định được: Hệ thống **không kích hoạt mô hình NLI**, lưu `language_flag` bằng mã ngôn ngữ phát hiện được (ví dụ `vi`, `fr`, `unknown`), thiết lập `needs_manual_review = True`, gán điểm an toàn `priority_score = 50.0` (`MEDIUM`) và chuyển thẳng về hàng đợi chờ duyệt (HTTP `201 Created`).
3. **Bộ lọc trước từ khóa khía cạnh (`src/preprocessing/keyword_prefilter.py` - WBS 1.3.3):**
   - Quét sự xuất hiện của các từ vựng chỉ báo đặc trưng của từng khía cạnh trong văn bản.
   - Chỉ kích hoạt suy luận NLI trên các khía cạnh có chỉ báo tiềm năng; nếu không phát hiện từ khóa cụ thể thì chuyển sang đánh giá khía cạnh `general`.
   - Giúp giảm từ **2x đến 3x thời gian suy luận** trên mỗi ticket so với việc duyệt vét cạn toàn bộ danh mục khía cạnh.

### 4.2. Danh mục khía cạnh nghiệp vụ CSKH (Taxonomy Config)
Danh mục khía cạnh được quản lý độc lập tại tệp cấu hình `configs/aspects.yaml` (WBS 1.4.2) theo cấu trúc chuẩn hóa:

| ID Khía cạnh | Tên nghiệp vụ tiếng Việt | Trọng số mặc định | Mô tả & Bộ phận tiếp nhận |
| :--- | :--- | :---: | :--- |
| `customer_service` | Dịch vụ khách hàng | **1.0** | Thái độ nhân viên, tốc độ phản hồi hỗ trợ (CS Team). |
| `refund_payment` | Hoàn tiền & Thanh toán | **1.0** | Trừ tiền trùng, lỗi cổng thanh toán, tranh chấp giao dịch (Finance). |
| `product_quality` | Chất lượng sản phẩm | **0.8** | Hàng hỏng hóc, lỗi kỹ thuật, sai mô tả, hàng giả (Warehouse/QC). |
| `shipping` | Vận chuyển & Giao hàng | **0.7** | Giao trễ, thất lạc kiện hàng, vỡ bao bì vận chuyển (Logistics). |
| `general` | Thắc mắc chung | **0.5** | Câu hỏi tài khoản, chính sách, tra cứu hướng dẫn (General Support). |

### 4.3. Kiến trúc mô hình Zero-shot NLI & Mẫu giả thuyết
- **Mô hình triển khai:** Kiến trúc suy luận ngôn ngữ tự nhiên Natural Language Inference với `distilbart-mnli` (baseline nhanh, nhẹ) hoặc `deberta-v3-base-zeroshot` (độ chính xác cao), fine-tuned trên dữ liệu phản hồi CSKH tiếng Anh qua kỹ thuật LoRA/PEFT (WBS 1.4.3).
- **Cơ chế phân tách 2 bước & Suy luận cảm xúc 3 lớp:**
  - **Bước 1 (Lọc trước khía cạnh):** Bộ lọc trước từ khóa (`keyword_prefilter.py`) quét các chỉ báo đặc thù để lọc ra danh sách ứng viên (candidate aspects) hoặc kích hoạt template NLI phát hiện khía cạnh khi cần: `"This customer feedback is related to {aspect}."`
  - **Bước 2 (Phân loại cảm xúc 3 lớp):** Với từng khía cạnh được phát hiện, mô hình suy luận 3 lớp cảm xúc: `{negative, neutral, positive}` theo mẫu giả thuyết: `"The customer expresses a {sentiment} feeling towards {aspect}."`
  - Khía cạnh không xuất hiện trong văn bản sẽ không được đưa vào danh sách `aspects` của `AbsaResult` (thay vì gán nhãn `not_mentioned` dư thừa, giúp giảm 2x–3x thời gian suy luận).

---

## 5. BÀI TOÁN 2: BỘ TÍNH ĐIỂM ƯU TIÊN & QUẢN LÝ HÀNG ĐỢI

Phụ trách chính: **Nguyễn Viết Pháp (Lead Dev Priority & UI)** | Kiểm thử & Nghiệm thu: **Nguyễn Phương Thảo (QA)**  
Các gói công việc WBS liên quan: `WBS 1.5.1`, `1.5.2`, `1.5.3`, `1.5.4`, `1.6.1`, `1.6.2`, `1.6.3`, `1.6.4`.

### 5.1. Công thức tính điểm ưu tiên toán học minh bạch (Worst-Aspect Priority Engine)
Hàm `calculate_priority(result: AbsaResult, text: str) -> PriorityBreakdown` thực hiện tính toán thuần túy (Pure Function) không phụ thuộc I/O theo công thức:

$$\text{score} = \min\left(100.0, \; \text{base} + \text{urgency\_bonus} + \text{intensity\_bonus} + \text{aspect\_bonus}\right)$$

#### Thành phần 1: Điểm nền cảm xúc tổng thể ($\text{base}$)
Xác định dựa trên `result.overall.label` và độ tin cậy `confidence`:
- **Negative:** $\text{base} = 60.0 \times \text{confidence}$ (dao động từ $30.0$ đến $60.0$).
- **Neutral:** $\text{base} = 20.0$.
- **Positive:** $\text{base} = 5.0$.

#### Thành phần 2: Điểm từ khóa khẩn cấp ($\text{urgency\_bonus}$)
Quét danh mục từ khóa khẩn cấp quy định trong `configs/priority_rules.yaml` (WBS 1.5.1):
- **Nhóm `critical`:** `urgent`, `immediately`, `asap`, `lawsuit`, `sue`, `lawyer`, `fraud`, `scam`, `chargeback`, `stolen`, `charged twice`.
- **Nhóm `high`:** `broken`, `refund`, `cancel`, `not working`, `never received`, `dispute`, `missing`, `damaged`, `overcharged`.
- **Cơ chế cộng điểm theo nhóm và vị trí (`urgency_points`):**
  - Từ khóa nhóm `critical`: **+30.0 điểm** ở câu cuối cùng, **+20.0 điểm** ở các câu phía trước.
  - Từ khóa nhóm `high`: **+15.0 điểm** ở câu cuối cùng, **+10.0 điểm** ở các câu phía trước.
  - Mỗi từ khóa chỉ tính điểm một lần (khớp không phân biệt hoa/thường theo ranh giới từ `\b...\b`).
  - Trần điểm khẩn cấp: $\text{urgency\_cap} = 30.0$.
- **Xử lý phủ định & ngữ cảnh giải quyết:**
  - Hủy điểm khi từ khóa nằm sát sau từ phủ định (`not`, `never`, `no`, `won't`, `doesn't`, `don't`, `didn't`, `without`), trừ nhóm hành động/quyền lợi `REMEDY_ACTION_KEYWORDS` (`refund`, `cancel`) vì cụm như `"no refund"` hoặc `"could not cancel"` vẫn là khiếu nại khẩn cấp.
  - Bỏ qua mệnh đề xác nhận đã giải quyết (`thanks for resolving`, `refund received`, `received my refund`, `issue resolved`, `already resolved`) nếu không kèm phủ định (`not received`, `not yet received`), đồng thời tách mệnh đề tương phản (`but`, `however`, `although`, `though`, `;`, `, `) để không bỏ sót sự cố mới ở vế sau.

#### Thành phần 3: Điểm cường độ cú pháp câu ($\text{intensity\_bonus}$)
Trích xuất từ module `src/ticket_triage/core/priority/intensity_extractor.py` (WBS 1.5.2):
- Cộng **+5.0 điểm** (theo `intensity_bonus` trong `priority_rules.yaml`) khi và chỉ khi:
  - Ticket chứa dấu chấm than liên tiếp (`!!!`), dấu hỏi dồn dập (`???`), HOẶC từ viết hoa toàn bộ (`CAPS LOCK`, độ dài $\ge 6$ ký tự);
  - **ĐIỀU KIỆN KÈM THEO:** Cảm xúc tổng thể `overall.label` phải là `negative` (tránh cộng nhầm trường hợp khách hàng phấn khích khen ngợi: *"EXCELLENT SERVICE!!!"*).

#### Thành phần 4: Điểm khía cạnh tiêu cực ($\text{aspect\_bonus}$)
Áp dụng nguyên lý *worst-aspect-wins* kết hợp phạt dồn đa khía cạnh:
- Tìm khía cạnh có giá trị phạt cao nhất: $V_{\text{worst}} = \max_{\{a \in \text{aspects} \mid a.\text{sentiment} = \text{negative}\}} \left( \text{weight}[a.\text{aspect}] \times a.\text{confidence} \times 10.0 \right)$.
- Với các khía cạnh tiêu cực còn lại, cộng phạt lũy kế $25\%$:
  $$\text{aspect\_bonus} = \min\left(\text{aspect\_cap}, \; V_{\text{worst}} + 0.25 \times \sum_{a \neq \text{worst}} \left( \text{weight}[a] \times a.\text{confidence} \times 10.0 \right)\right)$$
- Trong đó $\text{aspect\_cap} = 20.0$. Nếu danh sách khía cạnh rỗng (chế độ dự phòng cấp văn bản), $\text{aspect\_bonus} = 0.0$.

### 5.2. Phân cấp ngưỡng ưu tiên & Màu sắc hiển thị
Sau khi chuẩn hóa về thang điểm $[0.0, 100.0]$:

| Ngưỡng điểm | Cấp độ ưu tiên (`priority_level`) | Mã màu nhận diện | Quy định SLA phản hồi |
| :---: | :---: | :---: | :--- |
| $\mathbf{\ge 70.0}$ | **CRITICAL / CAO** | **Đỏ (`#EF4444`)** | Xử lý ngay lập tức trong vòng 15–30 phút. |
| $\mathbf{30.0 - 69.9}$ | **MEDIUM / TRUNG BÌNH** | **Vàng / Cam (`#F59E0B`)** | Xử lý trong vòng 2–4 giờ làm việc. |
| $\mathbf{< 30.0}$ | **LOW / THẤP** | **Xanh lục (`#10B981`)** | Xử lý trong vòng 24 giờ làm việc. |

### 5.3. Cấu trúc hàng đợi ưu tiên In-memory (`heapq`) & Tie-break FIFO
- **Cấu trúc hàng đợi (WBS 1.6.3):** Hệ thống cài đặt Max-Heap trong bộ nhớ bằng module `heapq` của Python, sử dụng khóa sắp xếp dạng tuple:
  $$\text{Heap Item} = \left(-\text{priority\_score}, \; \text{created\_at}, \; \text{ticket\_id}\right)$$
- **Quy tắc giải quyết đồng điểm (FIFO Tie-break):** Khi hai ticket có cùng điểm ưu tiên (`priority_score`), ticket nào được tiếp nhận trước (`created_at` nhỏ hơn) sẽ có độ ưu tiên cao hơn và được phục vụ trước.
- **Độ phức tạp thuật toán:** Thao tác lấy phần tử ưu tiên cao nhất `peek()` đạt độ phức tạp $O(1)$; thao tác thêm `push()` và rút `pop()` đạt $O(\log n)$.
- **Khôi phục trạng thái (Resilience):** Heap chỉ đóng vai trò bộ nhớ đệm (Cache). Khi khởi động lại ứng dụng, hệ thống tự động nạp lại toàn bộ các ticket chưa hoàn tất (`status != "resolved"`) từ SQLite vào heap.

### 5.4. Máy trạng thái vòng đời 4 bước (Ticket State Lifecycle)
Quản trị qua module `src/queue/state_manager.py` (WBS 1.6.4):

```mermaid
stateDiagram-v2
    [*] --> new: Tiếp nhận & Triage tự động
    new --> assigned: Phân công nhân sự CSKH
    assigned --> in_progress: Bắt đầu xử lý
    in_progress --> resolved: Hoàn tất & Đóng ticket
    resolved --> [*]
    
    assigned --> new: Hủy phân công
    in_progress --> assigned: Chuyển giao nhân sự
```

- Các chuyển đổi trạng thái ngoài quy trình trên sẽ bị chặn và trả về lỗi `HTTP 400 Bad Request`.
- Mỗi lần chuyển đổi trạng thái thành công, hệ thống tự động cập nhật trường thời gian `updated_at`.

---

## 6. CƠ SỞ DỮ LIỆU & GIAO DIỆN LẬP TRÌNH ỨNG DỤNG (FASTAPI)

Phụ trách chính: **Lê Công Quốc Mỹ (Tech Lead)** | Hỗ trợ CRUD: **Nguyễn Viết Pháp**  
Các gói công việc WBS liên quan: `WBS 1.6.1`, `1.6.2`, `1.8.1`.

### 6.1. Lược đồ cơ sở dữ liệu quan hệ (SQLite WAL & Neon PostgreSQL — SQLAlchemy 2.x ORM)

Hệ thống hỗ trợ chạy linh hoạt trên **SQLite (WAL mode)** ở máy cá nhân hoặc **Neon PostgreSQL** trên Cloud (`psycopg2-binary`, `pool_pre_ping=True`, `pool_recycle=300`, tách kết nối direct unpooled cho bước `init_db()`) với **7 bảng quan hệ**:
- Nhóm **Storefront & Auth**: `users` (`customer`/`admin`), `categories`, `products`, `product_reviews`, `product_review_aspects`.
- Nhóm **Triage & Priority**: `tickets` (bổ sung provenance `source`, `product_id`, `product_name`, `product_slug`, `user_id`, `author_name`) và `ticket_aspects`.

```mermaid
erDiagram
    CATEGORIES ||--o{ PRODUCTS : groups
    PRODUCTS ||--o{ PRODUCT_REVIEWS : receives
    USERS ||--o{ PRODUCT_REVIEWS : writes
    PRODUCT_REVIEWS ||--o{ PRODUCT_REVIEW_ASPECTS : contains
    TICKETS ||--o{ TICKET_ASPECTS : contains
    
    TICKETS {
        integer id PK "Khóa chính tự tăng"
        text content "Nội dung phản hồi thô"
        text processed_content "Văn bản sau tiền xử lý"
        string language_flag "Mã ngôn ngữ phát hiện (en, vi, fr, unknown)"
        string sentiment_label "Cảm xúc tổng thể (negative/neutral/positive)"
        float confidence "Độ tin cậy cảm xúc [0.0, 1.0]"
        float priority_score "Điểm ưu tiên [0.0, 100.0]"
        string priority_level "CRITICAL / MEDIUM / LOW"
        string dominant_aspect "Khía cạnh nghiêm trọng nhất"
        json priority_breakdown "Chi tiết các thành phần điểm"
        string status "new / assigned / in_progress / resolved"
        string assigned_to "Email/Tên nhân viên CSKH phụ trách"
        string source "direct_api / storefront_review"
        integer product_id "Liên kết ngữ cảnh sản phẩm"
        string product_name "Tên sản phẩm đính kèm"
        string product_slug "Slug sản phẩm"
        string author_name "Tên khách hàng gửi đánh giá"
        boolean needs_manual_review "Cờ yêu cầu xem xét thủ công"
        boolean low_confidence "Cờ độ tin cậy thấp (< 0.50)"
        datetime created_at "Thời điểm tạo (UTC)"
        datetime updated_at "Thời điểm cập nhật cuối (UTC)"
    }

    TICKET_ASPECTS {
        integer id PK "Khóa chính tự tăng"
        integer ticket_id FK "Liên kết tickets.id (CASCADE DELETE)"
        string aspect "ID khía cạnh (customer_service, shipping...)"
        string sentiment "negative / neutral / positive"
        float confidence "Độ tin cậy của khía cạnh [0.0, 1.0]"
        json terms "Cụm từ trích xuất (bật qua ENABLE_ABTE=true)"
    }
```

- Mọi thao tác ghi nhận một ticket cùng toàn bộ các khía cạnh liên quan (`ticket_aspects`) đều được thực thi trong **duy nhất một Database Transaction** đảm bảo tính toàn vẹn (ACID).

### 6.2. Danh mục RESTful API Endpoints (FastAPI Core & Storefront)

| Nhóm / Phương thức | Đường dẫn API | Mục đích & Nghiệp vụ | Phân quyền |
| :---: | :--- | :--- | :---: |
| `POST` | `/api/v1/auth/register`, `/login`, `GET /me` | Đăng ký khách hàng, đăng nhập cấp JWT HS256 & kiểm tra hồ sơ người dùng. | Public / Bearer |
| `GET` | `/api/v1/store/categories`, `/products`, `/products/{slug}` | Danh mục & chi tiết sản phẩm, tỷ lệ hài lòng và **Top `#1 · #2 · #3`** khía cạnh Bayesian từ AI ABSA. | Public |
| `POST` | `/api/v1/store/products/{slug}/reviews` | Khách hàng gửi bình luận $\rightarrow$ điều phối qua `TriageGatewayPort` $\rightarrow$ tạo Review + Ticket. | Customer / Admin |
| `POST` | `/api/v1/store/uploads/image` | Upload ảnh sản phẩm qua `ImageStoragePort` (Cloudinary hoặc Local fallback). | Admin |
| `POST` | `/api/v1/tickets`, `/tickets/triage` | Tiếp nhận & phân tích ticket (`POST /tickets`) hoặc thử nghiệm dry-run (`/tickets/triage`). | Admin |
| `GET` | `/api/v1/tickets`, `/tickets/queue`, `/tickets/{id}` | Danh sách vé theo độ ưu tiên, hàng đợi mở và chi tiết kèm `priority_breakdown`. | Admin |
| `PATCH` | `/api/v1/tickets/{id}/status` | Cập nhật trạng thái vòng đời (`status`) và người phụ trách (`assigned_to`) theo luật FSM. | Admin |
| `GET` | `/api/v1/meta/aspects` | Lấy danh mục chuẩn các khía cạnh CSKH từ `configs/aspects.yaml`. | Public |
| `GET` | `/api/v1/stats/overview`, `/stats/aspects` | Thống kê tổng quan & ma trận Khía cạnh × Cảm xúc phục vụ Admin Dashboard. | Admin |
| `GET` | `/api/v1/health` | Kiểm tra tình trạng API, chế độ gateway và trạng thái nạp mô hình AI (`model_loaded`, `is_mock`). | Public |
| `POST` | `/api/v1/infer` | Endpoint suy luận ABSA cho Standalone Model Worker (`model_worker:app`), dùng khi Cloud BE chạy `MODEL_NAME=remote`. | `X-Infer-Key` / Admin |

---

## 7. GIAO DIỆN STOREFRONT & CỔNG QUẢN TRỊ (REACT 18 SPA)

Phụ trách chính: **Nguyễn Viết Pháp & Nguyễn Phương Thảo**  
Các gói công việc WBS liên quan: `WBS 1.7.1`, `1.7.2`, `1.7.3`, `1.7.4`.

Giao diện React 18 + Vite + TypeScript tách bạch 2 không gian trải nghiệm:

### 7.0. Cửa hàng Storefront (`/`, `/products/:slug`) & Xác thực (`/login`)
- **Trang chủ Cửa hàng (`StorefrontPage`) & Chi tiết sản phẩm (`ProductDetailPage`):** Trình bày 8 sản phẩm từ dữ liệu M-ABSA; đánh giá 100% bằng AI ABSA qua tỷ lệ hài lòng tổng thể (`satisfaction_rate`) và xếp hạng **Top `#1 · #2 · #3` khía cạnh Bayesian** (`aspect_insights.py`).
- **Luồng viết đánh giá gọn nhẹ:** Khách hàng đã đăng nhập (`/login`) gửi bình luận $\rightarrow$ Storefront chỉ hiển thị thông báo cảm ơn dịu và gắn các chip khía cạnh/cảm xúc nhẹ trên thẻ bình luận (ẩn `ticket_id`, `priority_level` và cờ duyệt tay khỏi giao diện cửa hàng).
- **Phân quyền RBAC (`/login`, `AdminAccessDeniedPage`):** Tài khoản `customer` bị chặn truy cập `/admin/*`; chỉ tài khoản `admin` mới vào được 3 màn hình quản trị bên dưới.

### 7.1. Hộp thư ưu tiên (Triage Inbox View - WBS 1.7.1)
- Hiển thị danh sách ticket xếp theo `priority_score` giảm dần từ cao xuống thấp, hỗ trợ phân trang từ server (`offset` / `limit = 50`).
- Mỗi hàng ticket hiển thị thẻ phân màu theo mức độ ưu tiên lấy trực tiếp từ `priority_level` của API (`CRITICAL`: Nghiêm trọng, `MEDIUM`: Trung bình, `LOW`: Thấp), kèm điểm số và `aria-label` rõ ràng.
- Gắn chip khía cạnh trực quan theo tên tiếng Việt từ `/api/v1/meta/aspects`: Mỗi chip hiển thị tên khía cạnh kèm sắc thái cảm xúc (Tiêu cực: Đỏ, Trung tính: Xám, Tích cực: Xanh), ưu tiên xếp chip tiêu cực lên trước.
- Hiển thị huy hiệu cảnh báo nổi bật cho các ticket bị gắn cờ ngoại ngữ, `needs_manual_review` hoặc `low_confidence`.
- Hiển thị bảng **Phân bố khía cạnh** từ `stats.aspect_counts` của server cùng bộ lọc cố định layout theo khía cạnh (`aspect`), trạng thái xử lý (`status`) và cảm xúc (`sentiment`).

### 7.2. Bảng phân tích thống kê khía cạnh cảm xúc (Aspect Analytics View - WBS 1.7.2)
- Tích hợp các biểu đồ tương tác thời gian thực trên React Frontend sử dụng thư viện `Recharts`:
  - **KPI Overview Cards:** 4 thẻ chỉ số tổng hợp gồm **Tổng số ticket**, **Ưu tiên Nghiêm trọng** (kèm `%` hàng đợi), **Chưa đóng** (Mới / Đã giao / Xử lý) và **Đã giải quyết** (kèm `%` hoàn tất).
  - **Sentiment & Priority Pie Charts:** Hai biểu đồ tròn phân bổ tỷ lệ cảm xúc tổng thể và mức độ ưu tiên từ `GET /api/v1/stats/overview` (mỗi lát cắt gắn màu cố định theo nhóm trước khi lọc hạng mục `> 0`, tránh lệch màu).
  - **Aspect × Sentiment Stacked Bar Chart:** Biểu đồ cột xếp chồng **Ma trận Khía cạnh × Cảm xúc** dựng trực tiếp từ `GET /api/v1/stats/aspects`, trực quan hóa số lượng phản hồi Tiêu cực / Trung tính / Tích cực trên từng khía cạnh (`name_vi`).
  - **Aspect Frequency Bar Chart:** Biểu đồ cột thể hiện tần suất xuất hiện của từng khía cạnh CSKH (`name_vi`) từ `/api/v1/stats/overview`.

### 7.3. Khung kiểm thử phân loại thời gian thực (Live Tester Simulator - WBS 1.7.3)
- Kết nối `GET /api/v1/health` để hiển thị tên mô hình đang nạp và trạng thái (`Mock` / `AI thật` / `Chưa nạp model` / `Mất kết nối`).
- Hộp nhập liệu văn bản ticket kèm các nút mẫu thử nhanh để kiểm thử trực tiếp luồng xử lý toàn trình qua `POST /api/v1/tickets`:
  - Mức ưu tiên tính toán (`PriorityBadge`), cảm xúc tổng thể tiếng Việt kèm độ tin cậy, ngôn ngữ & cờ duyệt;
  - Danh sách các khía cạnh trích xuất được (`AspectChips`);
  - Bảng điểm ưu tiên và **danh sách giải trình chi tiết từng thành phần (`PriorityBreakdown` & `reasons`)**.

### 7.4. Thành phần thao tác cập nhật (Ticket Action Component - WBS 1.7.4)
- Cho phép nhân viên CSKH chọn một ticket trên bảng Inbox để mở hộp thoại chi tiết (render qua Portal cố định header/footer) xem toàn bộ nội dung gốc kèm highlight từ khóa chứng cứ và `PriorityBreakdown`.
- Thao tác nhanh trên bảng (`StatusSelect`): cập nhật trạng thái hợp lệ theo FSM (`new` → `assigned` / `in_progress`, `assigned` → `in_progress` / `new`, `in_progress` → `resolved` / `assigned`, `resolved` → `new`), khóa sẵn các lựa chọn bị cấm ở tầng UX (Backend `StateManager` giữ quyền kiểm duyệt cuối) kèm optimistic update và rollback khi lỗi.
- Tự động đồng bộ làm mới cache `tickets`, `stats` và `health` sau khi cập nhật.

---

## 8. VÍ DỤ MINH HỌA LUỒNG XỬ LÝ TOÀN TRÌNH

Bảng minh họa các ca kiểm thử điển hình phản ánh sự tương tác giữa Bài toán 1 (ABSA) và Bài toán 2 (Priority Engine):

| # | Nội dung phản hồi của khách hàng (`raw_text`) | Kết quả ABSA (Bài toán 1) | Tính toán điểm ưu tiên (Bài toán 2) | Điểm số & Phân cấp | Vị trí hàng đợi |
| :-: | :--- | :--- | :--- | :---: | :---: |
| **1** | *"I was charged twice for order #9921. Please refund immediately or I will dispute the chargeback with my bank!"* | `refund_payment` (neg, 0.95)<br>`overall`: neg (0.92) | Base: $60 \times 0.92 = 55.2$<br>Urgency: `charged twice` (+20.0), `refund` (+10.0), `immediately` (+20.0), `dispute` (+10.0), `chargeback` (+30.0) $\rightarrow$ cap **30.0**<br>Aspect: $1.0 \times 0.95 \times 10 = +9.5$ | **94.7**<br><span style="color:red">**CRITICAL**</span> | **Đầu hàng đợi (#1)** |
| **2** | *"My package is 10 days late and the tracking number is completely broken. This is ridiculous!!!"* | `shipping` (neg, 0.90)<br>`overall`: neg (0.88) | Base: $60 \times 0.88 = 52.8$<br>Urgency: "broken" (+10.0)<br>Intensity: "!!!" + neg (+5.0)<br>Aspect: $0.7 \times 0.90 \times 10 = +6.3$ | **74.1**<br><span style="color:red">**CRITICAL**</span> | **Ưu tiên cao (#2)** |
| **3** | *"The material feels cheap and the zipper broke on first use. Disappointed with the quality."* | `product_quality` (neg, 0.85)<br>`overall`: neg (0.80) | Base: $60 \times 0.80 = 48.0$<br>Urgency: 0.0 (không có từ khóa khẩn cấp)<br>Aspect: $0.8 \times 0.85 \times 10 = +6.8$ | **54.8**<br><span style="color:orange">**MEDIUM**</span> | **Hàng đợi giữa (#3)** |
| **4** | *"Could you please help me check if this wireless headset is compatible with Windows 11?"* | `general` (neu, 0.80)<br>`overall`: neu (0.85) | Base: 20.0 (Neutral)<br>Urgency: 0.0<br>Aspect: 0.0 | **20.0**<br><span style="color:green">**LOW**</span> | **Hàng đợi thường (#4)** |
| **5** | *"Thank you so much, the replacement item arrived today in perfect condition. Great support!"* | `customer_service` (pos, 0.95)<br>`shipping` (pos, 0.90)<br>`overall`: pos (0.95) | Base: 5.0 (Positive)<br>Urgency: 0.0<br>Aspect: 0.0 | **5.0**<br><span style="color:green">**LOW**</span> | **Cuối hàng đợi (#5)** |
| **6** | *"Tôi muốn yêu cầu hoàn tiền gấp cho đơn hàng bị giao sai sản phẩm."* *(Ngoại ngữ tiếng Việt)* | `lang_validator` chặn:<br>`detected_lang = "vi"` | Bỏ qua NLI, gắn cờ an toàn:<br>`needs_manual_review = True`<br>`score = 50.0` (Điểm sàn trung gian) | **50.0**<br><span style="color:orange">**MEDIUM**</span><br>*(Cờ duyệt thủ công)* | **Hàng chờ kiểm tra** |

---

## 9. KẾ HOẠCH KIỂM THỬ & TIÊU CHUẨN CHẤT LƯỢNG

Theo quy chuẩn nghiệm thu trong Project Charter và WBS v3.0:

### 9.1. Chỉ tiêu định lượng theo 2 bài toán
1. **Bài toán 1 — Năng lực mô hình ABSA Zero-shot NLI (WBS 1.4.4):**
   - Đạt chỉ số **F1-macro per-aspect $\ge 0.78$** trên tập dữ liệu kiểm thử CSKH tiếng Anh chuẩn hóa.
   - Độ chính xác phân loại cảm xúc khía cạnh (Aspect Sentiment Accuracy) đạt $\ge 80\%$.
   - Thời gian suy luận trung bình $\le 300\text{ms}$/ticket trên GPU.
2. **Bài toán 2 — Độ đồng thuận của Priority Engine (WBS 1.5.4):**
   - Xây dựng tập kiểm thử 150–200 ticket CSKH tiếng Anh gán nhãn thủ công (`testset_human_labeled.json` - WBS 1.2.4) với độ đồng thuận gán nhãn giữa 2 thành viên đạt Cohen's Kappa $\ge 0.80$.
   - Thuật toán Rule-based Priority Engine phải đạt **mức độ đồng thuận (Agreement) $\ge 80\%$** so với kết quả gán nhãn ưu tiên thủ công của con người.
   - Thao tác hàng đợi `heapq` đạt độ phức tạp $O(1)$ khi lấy phần tử đầu và $O(\log n)$ khi thêm/sửa.

### 9.2. Kế hoạch kiểm thử tích hợp & Tình huống biên
- **End-to-End Integration Tests (`tests/test_end_to_end_pipeline.py` - WBS 1.8.2):** Kiểm thử toàn trình từ khi tiếp nhận chuỗi text thô, qua tiền xử lý, suy luận ABSA, tính điểm ưu tiên, nạp hàng đợi `heapq`, lưu vào SQLite và phản hồi qua FastAPI endpoint.
- **Edge Cases & Exception Testing (`reports/edge_cases_test_report.md` - WBS 1.8.3):**
  - Chuỗi rỗng hoặc chỉ chứa khoảng trắng: Trả về lỗi `HTTP 422 Unprocessable Entity` rõ ràng, không làm sập pipeline.
  - Văn bản cực dài (> 2000 từ): Xử lý trích lọc an toàn không gây tràn bộ nhớ GPU/RAM.
  - Văn bản không chứa bất kỳ khía cạnh nào: Chuyển về khía cạnh `general`, áp dụng công thức nền an toàn.
  - Văn bản ngoại ngữ: Gắn cờ `needs_manual_review = True`, không gửi sang model NLI, trả về điểm trung gian an toàn.

---

## 10. PHÂN TÍCH RỦI RO, RÀNG BUỘC & RANH GIỚI PHẠM VI

### 10.1. Ràng buộc kỹ thuật & Ranh giới ngoài phạm vi (Out-of-Scope)
- **Ranh giới ngôn ngữ (English-only):** Hệ thống chỉ phân tích và định tuyến phản hồi viết bằng tiếng Anh. Không xây dựng hay tích hợp module dịch máy (`opus-mt-vi-en`) hay mô hình đa ngôn ngữ để đảm bảo độ chính xác ngữ nghĩa và tối ưu tài nguyên.
- **Ranh giới chấm điểm (Rule-based strictly):** Tuyệt đối không dùng mô hình Machine Learning / Deep Learning hộp đen để trực tiếp dự đoán điểm số ưu tiên nhằm bảo đảm tính minh bạch, có thể giải trình và kiểm toán được.
- **Hạ tầng ngân sách \$0/tháng:** Hỗ trợ chạy cục bộ bằng Docker Compose (`docker.yaml`, `docker-compose.prod.yml`) lẫn triển khai Cloud \$0/tháng (**Vercel** FE + **Render Free** BE ~81 MB RAM + **Neon PostgreSQL** + **Local DeBERTa Worker** qua Cloudflare Tunnel), không dùng dịch vụ trả phí hay message broker nặng (Kafka, Celery, Redis).
- **Xác thực & phân quyền tinh gọn (Stateless JWT RBAC):** Tách 2 vai trò `customer` (Storefront review) và `admin` (Admin Triage Portal), không phụ thuộc hệ thống IAM/RBAC doanh nghiệp cồng kềnh.

### 10.2. Ma trận rủi ro kỹ thuật & Biện pháp giảm thiểu

| Rủi ro kỹ thuật chính | Xác suất | Ảnh hưởng | Biện pháp kiểm soát & Giảm thiểu đã thiết kế |
| :--- | :---: | :---: | :--- |
| **1. Độ trễ suy luận của mô hình NLI Zero-shot** | Trung bình | Cao | Tích hợp **Keyword Pre-filtering** để chỉ suy luận trên các khía cạnh tiềm năng; nạp mô hình một lần duy nhất trong lifespan FastAPI; hỗ trợ batch inference. |
| **2. Giới hạn tài nguyên GPU Colab khi fine-tune** | Trung bình | Trung bình | Sử dụng kỹ thuật fine-tuning nhẹ **LoRA (PEFT)** trên nền mô hình gọn nhẹ (`distilbart-mnli`); lưu checkpoints định kỳ lên Google Drive. |
| **3. Lệch miền dữ liệu huấn luyện (Domain Shift)** | Trung bình | Trung bình | Dữ liệu huấn luyện xuất phát từ tập công khai (Amazon Reviews / Customer Support). Khắc phục bằng cách chuẩn hóa taxonomy thống nhất và kiểm chứng trên tập 150–200 ticket CSKH thực tế. |
| **4. Hiện tượng khách hàng lạm dụng từ khóa khẩn cấp** | Thấp | Trung bình | Xây dựng cơ chế phát hiện từ phủ định và ngữ cảnh đã giải quyết; kết hợp chặt chẽ giữa điểm nền cảm xúc và điểm khía cạnh để ngăn chặn việc tăng điểm ảo. |

---

## 11. PHÂN BỔ NHÂN SỰ & MA TRẬN TRÁCH NHIỆM (RACI MATRIX)

Dự án được phân bổ công việc chặt chẽ giữa 5 thành viên nhóm **DogTowFaces** theo đúng phân công trong Project Charter v3.0 và WBS v3.0:

| STT | Thành viên | Vai trò dự án | Trách nhiệm chính được phân công | Gói WBS phụ trách chính |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Võ Tấn Đức** | **Project Lead / PM** | Lập kế hoạch, quản lý tiến độ, duy trì GitHub Projects & Issues, kiểm soát rủi ro và thay đổi phạm vi, báo cáo GVHD. | WBS 1.1.1, 1.1.2, 1.1.3, 1.1.4, 1.1.5 |
| **2** | **Lê Công Quốc Mỹ** | **Technical Lead** | Thiết kế kiến trúc tổng thể 2 bài toán, bộ tiền xử lý & kiểm soát ngôn ngữ, lược đồ SQLite ORM, thiết kế và triển khai FastAPI backend. | WBS 1.2.1, 1.3.1, 1.3.2, 1.3.4, 1.6.1, 1.8.1 |
| **3** | **Nguyễn Văn Lê Duy** | **Lead Dev - Bài toán 1 (ABSA)** | Xây dựng pipeline mô hình Zero-shot NLI, cấu hình khía cạnh CSKH, bộ lọc từ khóa khía cạnh, fine-tune mô hình NLI và API suy luận ABSA. | WBS 1.2.2, 1.2.3, 1.2.5, 1.3.3, 1.4.1, 1.4.2, 1.4.3, 1.4.5 |
| **4** | **Nguyễn Viết Pháp** | **Lead Dev - Bài toán 2 (Priority & UI)** | Xây dựng Priority Engine rule-based, trích xuất cường độ câu, cấu trúc hàng đợi `heapq`, DAL CRUD và giao diện Dashboard React + Vite + Recharts. | WBS 1.5.1, 1.5.2, 1.5.3, 1.6.2, 1.6.3, 1.6.4, 1.7.1, 1.7.2, 1.7.3, 1.7.4 |
| **5** | **Nguyễn Phương Thảo** | **QA/QC Engineer** | Xây dựng testset 150–200 ticket CSKH gán nhãn thủ công; đo độ đồng thuận Cohen's Kappa; đánh giá F1-macro mô hình ABSA; kiểm thử tích hợp E2E. | WBS 1.2.4, 1.2.7, 1.4.4, 1.5.4, 1.8.2, 1.8.3 |

---

## 12. KẾ HOẠCH BÀN GIAO THEO CÁC CỘT MỐC (MILESTONES)

```text
[Tuần 1-2]  M1: Khởi tạo & Lập kế hoạch (Charter & WBS v3.0, CI Workflow)
   │
[Tuần 3-4]  M2: Thiết kế Kiến trúc, CSDL SQLite & Hợp đồng API
   │
[Tuần 5-6]  M3: Tiền xử lý, Bộ lọc từ khóa & NLI Baseline (Chạy với mock data)
   │
[Tuần 7]    M4: Sơ kết Sprint 1, Cấu hình Priority Rules & DAL CRUD
   │
[Tuần 8-9]  M5: ĐÓNG BĂNG BÀI TOÁN 1 (Mô hình ABSA Zero-shot NLI đạt F1-macro ≥ 0.78)
   │
[Tuần 10-11] M6: ĐÓNG BĂNG BÀI TOÁN 2 (Priority Engine & heapq đạt độ đồng thuận ≥ 80%)
   │
[Tuần 12]   M7: Hoàn thiện Dashboard & Tích hợp FastAPI Pipeline toàn trình
   │
[Tuần 13]   M8: ĐÓNG BĂNG MÃ NGUỒN TOÀN HỆ THỐNG (Code Freeze, Test ca biên, Seed demo)
   │
[Tuần 14]   M9: Đóng gói Evidence Package, Báo cáo kỹ thuật tổng kết & Slide bảo vệ
   │
[Tuần 15]   M10: Bảo vệ đồ án tốt nghiệp & Demo trực tiếp trước Hội đồng chuyên môn
```

---

*Tài liệu này là căn cứ kỹ thuật chính thức và duy nhất của đồ án `TICKET-TRIAGE-01`, thay thế toàn bộ các bản thảo thiết kế trước đây và có hiệu lực thi hành kể từ ngày ban hành.*