import type {
  AspectInsightOut,
  AspectMetaItem,
  AspectOut,
  AspectStatItem,
  AuthResponse,
  CategoryOut,
  HealthResponse,
  LoginIn,
  PriorityLevel,
  ProductDetailResponse,
  ProductInsightsOut,
  ProductOut,
  ProductSummaryOut,
  RegisterIn,
  ReviewCreateIn,
  ReviewCreateResponse,
  ReviewOut,
  Sentiment,
  SentimentSummary,
  TicketOut,
  UserOut,
} from "../../api/schema";
import { MOCK_ASPECTS, MOCK_STATS, MOCK_TICKETS } from "../../mocks/tickets";
import type {
  AdminTriageServicePort,
  AuthServicePort,
  ProductDetailQuery,
  ProductListQuery,
  ServicesBundle,
  StorefrontServicePort,
  TicketListQuery,
  TokenStoragePort,
} from "../ports";
import { MemoryTokenStorage } from "../storage/localStorageToken";

const MOCK_ASPECT_STATS: AspectStatItem[] = [
  { aspect: "customer_service", sentiment: "negative", count: 12 },
  { aspect: "customer_service", sentiment: "neutral", count: 4 },
  { aspect: "customer_service", sentiment: "positive", count: 3 },
  { aspect: "refund_payment", sentiment: "negative", count: 18 },
  { aspect: "refund_payment", sentiment: "neutral", count: 3 },
  { aspect: "refund_payment", sentiment: "positive", count: 1 },
  { aspect: "product_quality", sentiment: "negative", count: 14 },
  { aspect: "product_quality", sentiment: "neutral", count: 5 },
  { aspect: "product_quality", sentiment: "positive", count: 4 },
  { aspect: "shipping", sentiment: "negative", count: 16 },
  { aspect: "shipping", sentiment: "neutral", count: 6 },
  { aspect: "shipping", sentiment: "positive", count: 2 },
  { aspect: "general", sentiment: "negative", count: 3 },
  { aspect: "general", sentiment: "neutral", count: 20 },
  { aspect: "general", sentiment: "positive", count: 8 },
];

const DEMO_USERS: Record<string, { password: string; user: UserOut }> = {
  "admin@triage.shop": {
    password: "Admin@123",
    user: {
      id: 1,
      email: "admin@triage.shop",
      full_name: "Quản trị viên Triage",
      role: "admin",
      created_at: "2026-01-01T00:00:00.000Z",
    },
  },
  "customer@triage.shop": {
    password: "Customer@123",
    user: {
      id: 2,
      email: "customer@triage.shop",
      full_name: "Minh Khách Hàng",
      role: "customer",
      created_at: "2026-01-01T00:00:00.000Z",
    },
  },
};

const INITIAL_CATEGORIES: CategoryOut[] = [
  {
    id: 1,
    slug: "smartphones",
    name: "Điện thoại",
    description: "Smartphone hiệu năng cao, pin bền và camera sắc nét",
    icon: "smartphone",
    product_count: 3,
  },
  {
    id: 2,
    slug: "laptops",
    name: "Laptop",
    description: "Laptop học tập, di động mỏng nhẹ và máy trạm hiệu năng",
    icon: "laptop",
    product_count: 3,
  },
  {
    id: 3,
    slug: "accessories",
    name: "Phụ kiện & Thiết bị",
    description: "Ốp bảo vệ, bàn phím và thiết bị ngoại vi đồng bộ",
    icon: "cpu",
    product_count: 2,
  },
];

const INITIAL_PRODUCTS: ProductOut[] = [
  {
    id: 1,
    category_id: 1,
    category_slug: "smartphones",
    category_name: "Điện thoại",
    slug: "aerophone-pro-256",
    name: "AeroPhone Pro 256GB",
    short_description: "Flagship camera 50MP, bộ nhớ 256GB và cảm biến vân tay siêu nhạy.",
    description:
      "AeroPhone Pro 256GB kết hợp cụm camera độ phân giải cao, bộ nhớ lưu trữ lớn và tốc độ xử lý mượt mà cho công việc lẫn giải trí cả ngày dài.",
    price: 749,
    image_url: "/images/products/aerophone-pro.svg",
    sku: "PH-AERO-256",
    stock: 18,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 2,
    category_id: 1,
    category_slug: "smartphones",
    category_name: "Điện thoại",
    slug: "nova-5g-lite",
    name: "Nova 5G Lite 128GB",
    short_description: "Smartphone 5G tầm trung tối ưu pin và chi phí cho nhu cầu hàng ngày.",
    description:
      "Nova 5G Lite nổi bật với viên pin bền bỉ, giao diện thân thiện và mức giá hợp lý cho sinh viên và nhân viên văn phòng.",
    price: 379,
    image_url: "/images/products/nova-5g-lite.svg",
    sku: "PH-NOVA-128",
    stock: 32,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 3,
    category_id: 1,
    category_slug: "smartphones",
    category_name: "Điện thoại",
    slug: "zenith-ultra-5g",
    name: "Zenith Ultra 5G 512GB",
    short_description: "Dòng flagship cao cấp khung kim loại, màn hình OLED 120Hz.",
    description:
      "Zenith Ultra 5G được thiết kế cho người dùng chuyên sâu với không gian lưu trữ 512GB, sạc nhanh và độ hoàn thiện chắc chắn.",
    price: 899,
    image_url: "/images/products/zenith-ultra.svg",
    sku: "PH-ZEN-512",
    stock: 12,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 4,
    category_id: 2,
    category_slug: "laptops",
    category_name: "Laptop",
    slug: "chromeflip-book-14",
    name: "ChromeFlip Book 14 2-in-1",
    short_description: "Laptop gập 360 độ gọn nhẹ, khởi động nhanh cho học tập và văn phòng.",
    description:
      "ChromeFlip Book 14 linh hoạt chuyển đổi giữa chế độ laptop và máy tính bảng với bản lề bền bỉ và thời lượng pin cả ngày.",
    price: 469,
    image_url: "/images/products/chromeflip-14.svg",
    sku: "LP-CFLIP-14",
    stock: 24,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 5,
    category_id: 2,
    category_slug: "laptops",
    category_name: "Laptop",
    slug: "ultrabook-air-13",
    name: "UltraBook Air 13",
    short_description: "Laptop di động siêu mỏng 1.1kg, pin 10 giờ cho người hay di chuyển.",
    description:
      "UltraBook Air 13 tối ưu tính di động với khung nhôm nguyên khối, bàn phím êm và thời lượng pin dài cho lịch trình làm việc linh hoạt.",
    price: 999,
    image_url: "/images/products/ultrabook-air.svg",
    sku: "LP-UAIR-13",
    stock: 15,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 6,
    category_id: 2,
    category_slug: "laptops",
    category_name: "Laptop",
    slug: "prowork-studio-15",
    name: "ProWork Studio 15",
    short_description: "Máy trạm di động màn hình 15.6 inch sắc nét cho lập trình và đồ họa.",
    description:
      "ProWork Studio 15 trang bị cấu hình mạnh mẽ, màn hình độ phủ màu cao và hệ thống tản nhiệt ổn định cho tác vụ nặng.",
    price: 1399,
    image_url: "/images/products/prowork-studio.svg",
    sku: "LP-PRO-15",
    stock: 9,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 7,
    category_id: 3,
    category_slug: "accessories",
    category_name: "Phụ kiện & Thiết bị",
    slug: "shieldglass-case-kit",
    name: "ShieldGlass Case & Screen Protector Kit",
    short_description: "Bộ ốp chống sốc và kính cường lực bảo vệ màn hình chống trầy xước.",
    description:
      "Bộ phụ kiện bảo vệ toàn diện gồm ốp lưng ôm sát và kính cường lực độ trong cao, dễ dán, chống va đập và đóng gói cẩn thận khi giao hàng.",
    price: 29,
    image_url: "/images/products/shieldglass-kit.svg",
    sku: "AC-SHD-01",
    stock: 65,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 8,
    category_id: 3,
    category_slug: "accessories",
    category_name: "Phụ kiện & Thiết bị",
    slug: "tactile-pro-keyboard",
    name: "Tactile Pro Keyboard & Trackpad",
    short_description: "Bàn phím không dây có đèn nền và bàn di cảm ứng mượt mà độ trễ thấp.",
    description:
      "Tactile Pro mang lại trải nghiệm gõ êm ái, hành trình phím chuẩn xác và trackpad đa điểm tương thích tốt với laptop và máy tính bảng.",
    price: 119,
    image_url: "/images/products/tactile-keyboard.svg",
    sku: "AC-KBD-PRO",
    stock: 28,
    created_at: "2026-01-01T00:00:00.000Z",
  },
];

function createSeedReview(
  id: number,
  productId: number,
  authorName: string,
  content: string,
  sentiment: Sentiment,
  priorityLevel: PriorityLevel,
  priorityScore: number,
  aspects: AspectOut[],
  needsManualReview = false,
  minutesAgo = 60 * id,
): ReviewOut {
  return {
    id,
    product_id: productId,
    user_id: 2,
    author_name: authorName,
    ticket_id: 200 + id,
    title: null,
    content,
    sentiment_label: sentiment,
    confidence: needsManualReview ? 0.62 : 0.91,
    priority_score: priorityScore,
    priority_level: priorityLevel,
    needs_manual_review: needsManualReview,
    aspects,
    created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  };
}

const INITIAL_REVIEWS_BY_SLUG: Record<string, ReviewOut[]> = {
  "aerophone-pro-256": [
    createSeedReview(
      1,
      1,
      "Maya Patel",
      "I have been using this phone for more than a month and it's amazing. Camera quality is so awesome. Battery performance is good and display is crystal clear.",
      "positive",
      "LOW",
      15,
      [
        { aspect: "product_quality", sentiment: "positive", confidence: 0.95 },
        { aspect: "shipping", sentiment: "positive", confidence: 0.88 },
      ],
      false,
      120,
    ),
    createSeedReview(
      2,
      1,
      "Alex Chen",
      "Mobile started to give problems on 8th day itself. Display is not working or nothing displaying only fingerprint sensor is poping. Such a horrible experience.",
      "negative",
      "CRITICAL",
      82.5,
      [{ aspect: "product_quality", sentiment: "negative", confidence: 0.93 }],
      false,
      300,
    ),
    createSeedReview(
      3,
      1,
      "David Miller",
      "Fingerprint is so smooth, battery life is long and fast delivery arrived neatly packaged.",
      "positive",
      "LOW",
      12,
      [
        { aspect: "product_quality", sentiment: "positive", confidence: 0.91 },
        { aspect: "shipping", sentiment: "positive", confidence: 0.89 },
      ],
      false,
      480,
    ),
    createSeedReview(
      4,
      1,
      "Maya Patel",
      "Cáp sạc điện thoại và phích cắm USB. Không tai nghe.",
      "neutral",
      "MEDIUM",
      50,
      [{ aspect: "product_quality", sentiment: "neutral", confidence: 0.7 }],
      true,
      1440,
    ),
  ],
  "nova-5g-lite": [
    createSeedReview(
      5,
      2,
      "David Miller",
      "Battery lasts easily through two busy workdays and the 5G reception is stable everywhere.",
      "positive",
      "LOW",
      10,
      [{ aspect: "product_quality", sentiment: "positive", confidence: 0.92 }],
    ),
    createSeedReview(
      6,
      2,
      "Alex Chen",
      "nhanh giao hàng! sẽ mua lại trong tương lai. đề xuất..",
      "neutral",
      "MEDIUM",
      50,
      [{ aspect: "shipping", sentiment: "neutral", confidence: 0.65 }],
      true,
    ),
  ],
  "zenith-ultra-5g": [
    createSeedReview(
      7,
      3,
      "Maya Patel",
      "The 120Hz OLED display and solid aluminum frame feel truly flagship.",
      "positive",
      "LOW",
      14,
      [{ aspect: "product_quality", sentiment: "positive", confidence: 0.94 }],
    ),
  ],
  "chromeflip-book-14": [
    createSeedReview(
      8,
      4,
      "Alex Chen",
      "Convertible 2-in-1 hinge feels sturdy and customer support answered my setup question quickly.",
      "positive",
      "LOW",
      15,
      [
        { aspect: "product_quality", sentiment: "positive", confidence: 0.9 },
        { aspect: "customer_service", sentiment: "positive", confidence: 0.86 },
      ],
    ),
  ],
  "ultrabook-air-13": [
    createSeedReview(
      9,
      5,
      "David Miller",
      "Ultra light to carry around campus and the 10-hour battery life actually holds up.",
      "positive",
      "LOW",
      11,
      [
        { aspect: "product_quality", sentiment: "positive", confidence: 0.95 },
        { aspect: "shipping", sentiment: "positive", confidence: 0.87 },
      ],
    ),
  ],
  "prowork-studio-15": [
    createSeedReview(
      10,
      6,
      "Maya Patel",
      "Color-accurate 15.6 inch panel and quiet thermal fans even during long builds.",
      "positive",
      "LOW",
      13,
      [{ aspect: "product_quality", sentiment: "positive", confidence: 0.92 }],
    ),
  ],
  "shieldglass-case-kit": [
    createSeedReview(
      11,
      7,
      "Alex Chen",
      "Arrived fast in protective packaging and the screen protector fits without bubbles.",
      "positive",
      "LOW",
      12,
      [
        { aspect: "shipping", sentiment: "positive", confidence: 0.93 },
        { aspect: "product_quality", sentiment: "positive", confidence: 0.89 },
      ],
    ),
  ],
  "tactile-pro-keyboard": [
    createSeedReview(
      12,
      8,
      "David Miller",
      "I love the backlit keyboard and responsive trackpad for late-night typing.",
      "positive",
      "LOW",
      10,
      [{ aspect: "product_quality", sentiment: "positive", confidence: 0.96 }],
    ),
  ],
};

function classifyMockText(content: string): {
  sentiment: Sentiment;
  priorityLevel: PriorityLevel;
  priorityScore: number;
  aspects: AspectOut[];
  needsManualReview: boolean;
} {
  const lower = content.toLowerCase();
  const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(content);
  const isRefund = /(refund|charge|charged|twice|billing|bank|payment|chargeback)/.test(lower);
  const isShipping = /(ship|delivery|deliver|package|late|delay)/.test(lower);
  const isService = /(support|agent|staff|service|reply|rude)/.test(lower);
  const isQuality = /(camera|battery|screen|display|keyboard|quality|broken|stopped working|defect)/.test(lower);
  const isNegative = /(broken|stopped|not working|horrible|bad|twice|chargeback|urgent|issue|late|refund)/.test(lower);
  const isPositive = /(amazing|excellent|great|love|awesome|good|smooth|fast|recommend|best)/.test(lower) && !isNegative;

  const sentiment: Sentiment = hasVietnamese ? "neutral" : isNegative ? "negative" : isPositive ? "positive" : "neutral";
  const detectedAspectIds: string[] = [];
  if (isRefund) detectedAspectIds.push("refund_payment");
  if (isQuality) detectedAspectIds.push("product_quality");
  if (isShipping) detectedAspectIds.push("shipping");
  if (isService) detectedAspectIds.push("customer_service");
  if (detectedAspectIds.length === 0) detectedAspectIds.push("general");

  const aspects: AspectOut[] = detectedAspectIds.map((aspect) => ({
    aspect,
    sentiment,
    confidence: hasVietnamese ? 0.62 : 0.91,
  }));

  const priorityScore = hasVietnamese ? 50 : sentiment === "negative" ? (isRefund ? 88 : 72) : 15;
  const priorityLevel: PriorityLevel = priorityScore >= 70 ? "CRITICAL" : priorityScore >= 30 ? "MEDIUM" : "LOW";

  return { sentiment, priorityLevel, priorityScore, aspects, needsManualReview: hasVietnamese };
}

function buildInsights(reviews: ReviewOut[], aspectMeta: AspectMetaItem[] = MOCK_ASPECTS): ProductInsightsOut {
  const positiveReviewCount = reviews.filter((r) => r.sentiment_label === "positive").length;
  const neutralReviewCount = reviews.filter((r) => r.sentiment_label === "neutral").length;
  const negativeReviewCount = reviews.filter((r) => r.sentiment_label === "negative").length;
  const totalReviews = reviews.length;
  const satisfactionRate = totalReviews > 0 ? Number((positiveReviewCount / totalReviews).toFixed(4)) : 0;

  const grouped = new Map<string, { pos: number; neu: number; neg: number }>();
  for (const review of reviews) {
    for (const asp of review.aspects) {
      const bucket = grouped.get(asp.aspect) ?? { pos: 0, neu: 0, neg: 0 };
      if (asp.sentiment === "positive") bucket.pos += 1;
      else if (asp.sentiment === "negative") bucket.neg += 1;
      else bucket.neu += 1;
      grouped.set(asp.aspect, bucket);
    }
  }

  const metaById = new Map(aspectMeta.map((item) => [item.id, item]));
  const unsorted: AspectInsightOut[] = Array.from(grouped.entries()).map(([aspectId, c]) => {
    const total = c.pos + c.neu + c.neg;
    const positiveRatio = total > 0 ? Number((c.pos / total).toFixed(4)) : 0;
    const rankingScore = Number(((c.pos + 1) / (total + 2)).toFixed(4));
    const sentimentSummary: SentimentSummary =
      positiveRatio >= 0.6 ? "positive" : positiveRatio >= 0.35 ? "mixed" : "negative";
    const meta = metaById.get(aspectId);
    return {
      aspect_id: aspectId,
      name_vi: meta?.name_vi ?? aspectId,
      description: meta?.description ?? "",
      rank: null,
      total_mentions: total,
      positive_count: c.pos,
      neutral_count: c.neu,
      negative_count: c.neg,
      positive_ratio: positiveRatio,
      ranking_score: rankingScore,
      sentiment_summary: sentimentSummary,
      is_highly_rated: c.pos >= 1 && positiveRatio >= 0.6,
      top_terms: [],
    };
  });

  unsorted.sort((a, b) => {
    if (a.is_highly_rated !== b.is_highly_rated) return a.is_highly_rated ? -1 : 1;
    if (a.ranking_score !== b.ranking_score) return b.ranking_score - a.ranking_score;
    if (a.positive_count !== b.positive_count) return b.positive_count - a.positive_count;
    if (a.total_mentions !== b.total_mentions) return b.total_mentions - a.total_mentions;
    return a.aspect_id.localeCompare(b.aspect_id);
  });

  const topRanked: AspectInsightOut[] = [];
  let rank = 1;
  const ranked = unsorted.map((item) => {
    if (item.is_highly_rated && rank <= 3) {
      const rankedItem = { ...item, rank };
      rank += 1;
      topRanked.push(rankedItem);
      return rankedItem;
    }
    return item;
  });

  const summaryTextVi =
    totalReviews === 0
      ? "Chưa có bình luận nào cho sản phẩm này."
      : topRanked.length > 0
        ? `Top khía cạnh được đánh giá cao: ${topRanked.map((item) => `#${item.rank} ${item.name_vi} (${Math.round(item.positive_ratio * 100)}% tích cực)`).join(", ")}.`
        : `Đã phân tích ${totalReviews} bình luận bằng AI ABSA với tỷ lệ hài lòng ${Math.round(satisfactionRate * 100)}%.`;

  return {
    total_reviews: totalReviews,
    positive_review_count: positiveReviewCount,
    neutral_review_count: neutralReviewCount,
    negative_review_count: negativeReviewCount,
    satisfaction_rate: satisfactionRate,
    summary_text_vi: summaryTextVi,
    aspects: ranked,
    top_ranked_aspects: topRanked,
  };
}

export function createMockServices(tokenStorage: TokenStoragePort = new MemoryTokenStorage()): ServicesBundle {
  const reviewsBySlug = new Map<string, ReviewOut[]>(
    Object.entries(INITIAL_REVIEWS_BY_SLUG).map(([slug, list]) => [slug, [...list]]),
  );
  const registeredUsers = new Map(Object.entries(DEMO_USERS));

  const getCurrentMockUser = (): UserOut | null => {
    const token = tokenStorage.getToken();
    if (!token || !token.startsWith("mock-token:")) return null;
    const email = token.slice("mock-token:".length).toLowerCase();
    return registeredUsers.get(email)?.user ?? null;
  };

  const auth: AuthServicePort = {
    async login(payload: LoginIn): Promise<AuthResponse> {
      const entry = registeredUsers.get(payload.email.trim().toLowerCase());
      if (!entry || entry.password !== payload.password) {
        throw new Error("[401] Email hoặc mật khẩu không chính xác");
      }
      const accessToken = `mock-token:${entry.user.email}`;
      return { access_token: accessToken, token_type: "bearer", user: entry.user };
    },
    async register(payload: RegisterIn): Promise<AuthResponse> {
      const email = payload.email.trim().toLowerCase();
      if (registeredUsers.has(email)) {
        throw new Error("[409] Email đã được đăng ký");
      }
      const user: UserOut = {
        id: registeredUsers.size + 1,
        email,
        full_name: payload.full_name.trim(),
        role: "customer",
        created_at: new Date().toISOString(),
      };
      registeredUsers.set(email, { password: payload.password, user });
      return { access_token: `mock-token:${email}`, token_type: "bearer", user };
    },
    async me(): Promise<UserOut> {
      const user = getCurrentMockUser();
      if (!user) {
        throw new Error("[401] Phiên đăng nhập không hợp lệ");
      }
      return user;
    },
  };

  const storefront: StorefrontServicePort = {
    async listCategories() {
      return INITIAL_CATEGORIES.map((c) => ({ ...c }));
    },
    async listProducts(query: ProductListQuery = {}) {
      let filtered = [...INITIAL_PRODUCTS];
      if (query.category) {
        filtered = filtered.filter((p) => p.category_slug === query.category);
      }
      if (query.q?.trim()) {
        const q = query.q.trim().toLowerCase();
        filtered = filtered.filter((p) =>
          `${p.name} ${p.short_description} ${p.sku} ${p.category_name}`.toLowerCase().includes(q),
        );
      }
      const summaries: ProductSummaryOut[] = filtered.map((product) => {
        const insights = buildInsights(reviewsBySlug.get(product.slug) ?? []);
        return {
          ...product,
          total_reviews: insights.total_reviews,
          satisfaction_rate: insights.satisfaction_rate,
          top_ranked_aspects: insights.top_ranked_aspects,
        };
      });
      const offset = query.offset ?? 0;
      const limit = query.limit ?? 24;
      return {
        items: summaries.slice(offset, offset + limit),
        total: summaries.length,
        limit,
        offset,
      };
    },
    async getProductDetail(slug: string, query: ProductDetailQuery = {}): Promise<ProductDetailResponse> {
      const product = INITIAL_PRODUCTS.find((p) => p.slug === slug);
      if (!product) {
        throw new Error(`[404] Không tìm thấy sản phẩm '${slug}'`);
      }
      const allReviews = reviewsBySlug.get(slug) ?? [];
      const insights = buildInsights(allReviews);
      const filteredReviews = query.aspect
        ? allReviews.filter((r) => r.aspects.some((a) => a.aspect === query.aspect))
        : allReviews;
      const offset = query.offset ?? 0;
      const limit = query.limit ?? 50;
      return {
        product,
        insights,
        reviews: filteredReviews.slice(offset, offset + limit),
        total_filtered_reviews: filteredReviews.length,
      };
    },
    async submitReview(slug: string, payload: ReviewCreateIn): Promise<ReviewCreateResponse> {
      const product = INITIAL_PRODUCTS.find((p) => p.slug === slug);
      if (!product) {
        throw new Error(`[404] Không tìm thấy sản phẩm '${slug}'`);
      }
      const user = getCurrentMockUser() ?? DEMO_USERS["customer@triage.shop"].user;
      const triage = classifyMockText(payload.content);
      const ticketId = Date.now();
      const review: ReviewOut = {
        id: ticketId,
        product_id: product.id,
        user_id: user.id,
        author_name: user.full_name,
        ticket_id: ticketId,
        title: payload.title ?? null,
        content: payload.content,
        sentiment_label: triage.sentiment,
        confidence: triage.needsManualReview ? 0.62 : 0.92,
        priority_score: triage.priorityScore,
        priority_level: triage.priorityLevel,
        needs_manual_review: triage.needsManualReview,
        aspects: triage.aspects,
        created_at: new Date().toISOString(),
      };
      const existing = reviewsBySlug.get(slug) ?? [];
      const updatedList = [review, ...existing];
      reviewsBySlug.set(slug, updatedList);

      MOCK_TICKETS.unshift({
        id: ticketId,
        content: payload.content,
        language_flag: triage.needsManualReview ? "vi" : "en",
        needs_manual_review: triage.needsManualReview,
        sentiment_label: triage.sentiment,
        confidence: review.confidence,
        low_confidence: false,
        priority_score: triage.priorityScore,
        priority_level: triage.priorityLevel,
        dominant_aspect: triage.aspects[0]?.aspect ?? "general",
        status: "new",
        source: "storefront_review",
        product_id: product.id,
        product_name: product.name,
        product_slug: product.slug,
        author_name: user.full_name,
        aspects: triage.aspects,
        created_at: review.created_at,
        updated_at: review.created_at,
      });

      return {
        review,
        triage: {
          ticket_id: ticketId,
          sentiment_label: triage.sentiment,
          confidence: review.confidence,
          priority_score: triage.priorityScore,
          priority_level: triage.priorityLevel,
          dominant_aspect: triage.aspects[0]?.aspect ?? "general",
          needs_manual_review: triage.needsManualReview,
          aspects: triage.aspects,
        },
        insights: buildInsights(updatedList),
      };
    },
    async uploadProductImage(file: File) {
      return { image_url: `/images/products/${encodeURIComponent(file.name)}` };
    },
  };

  const adminTriage: AdminTriageServicePort = {
    async getHealth(): Promise<HealthResponse> {
      return {
        status: "ok",
        version: "0.1.0",
        model_name: "mock",
        is_mock: true,
        model_loaded: true,
        queue_size: MOCK_TICKETS.filter((t) => t.status !== "resolved").length,
        triage_gateway_mode: "local",
      };
    },
    async listAspectsMeta() {
      return MOCK_ASPECTS;
    },
    async listTickets(query: TicketListQuery = {}) {
      let items = [...MOCK_TICKETS];
      if (query.status) items = items.filter((t) => t.status === query.status);
      if (query.aspect) items = items.filter((t) => t.aspects.some((a) => a.aspect === query.aspect));
      if (query.sentiment) items = items.filter((t) => t.sentiment_label === query.sentiment);
      const limit = query.limit ?? 50;
      const offset = query.offset ?? 0;
      return {
        items: items.slice(offset, offset + limit),
        total: items.length,
        limit,
        offset,
      };
    },
    async getTicketDetail(id: number): Promise<TicketOut> {
      const found = MOCK_TICKETS.find((t) => t.id === id);
      if (!found) throw new Error("Ticket not found in mock");
      return found;
    },
    async triageTicket(payload) {
      const triage = classifyMockText(payload.content);
      const newTicket: TicketOut = {
        id: Date.now(),
        content: payload.content,
        language_flag: triage.needsManualReview ? "vi" : "en",
        needs_manual_review: triage.needsManualReview,
        sentiment_label: triage.sentiment,
        confidence: 0.92,
        low_confidence: false,
        priority_score: triage.priorityScore,
        priority_level: triage.priorityLevel,
        dominant_aspect: triage.aspects[0]?.aspect ?? "general",
        priority_breakdown: {
          score: triage.priorityScore,
          base: 55.2,
          urgency_bonus: triage.priorityLevel === "CRITICAL" ? 20.0 : 0,
          intensity_bonus: 0,
          aspect_bonus: 7.3,
          reasons: ["Base score: 55.2", "Mock triage analysis"],
        },
        status: "new",
        source: "direct_api",
        aspects: triage.aspects,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      MOCK_TICKETS.unshift(newTicket);
      return newTicket;
    },
    async updateTicketStatus(id, payload) {
      const index = MOCK_TICKETS.findIndex((item) => item.id === id);
      if (index === -1) {
        throw new Error(`Không tìm thấy ticket #${id} trong dữ liệu mẫu`);
      }
      const updated: TicketOut = {
        ...MOCK_TICKETS[index],
        status: payload.status,
        assigned_to: payload.assigned_to !== undefined ? payload.assigned_to : MOCK_TICKETS[index].assigned_to,
        updated_at: new Date().toISOString(),
      };
      MOCK_TICKETS[index] = updated;
      return updated;
    },
    async getStatsOverview() {
      return MOCK_STATS;
    },
    async getAspectsStats() {
      return MOCK_ASPECT_STATS;
    },
  };

  return {
    mode: "mock",
    tokenStorage,
    auth,
    storefront,
    adminTriage,
    setUnauthorizedHandler: () => {
      // No-op in mock mode.
    },
  };
}
