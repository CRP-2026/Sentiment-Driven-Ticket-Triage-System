import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  ChevronRight,
  LockKeyhole,
  MessageSquareText,
  Package,
  ShieldCheck,
  Sparkles,
  Truck,
  UserRound,
} from "lucide-react";
import { useAspects, useProductDetail, useSubmitReview } from "../api/hooks";
import type {
  AspectInsightOut,
  Sentiment,
  SentimentSummary,
} from "../api/schema";
import { useOptionalAuth } from "../lib/auth";
import { formatDate } from "../lib/format";
import { getAspectDisplayName } from "../lib/ticketHelpers";
import { money, ProductVisual, StoreHeaderActions } from "./StorefrontPage";

const SENTIMENT_LABELS: Record<Sentiment, string> = {
  positive: "Tích cực",
  neutral: "Trung tính",
  negative: "Tiêu cực",
};

function getAuthorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KH";
  return parts
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function getSummaryGlyph(summary: SentimentSummary): string {
  if (summary === "positive") return "✓";
  if (summary === "mixed") return "~";
  return "!";
}

export const ProductDetailPage: React.FC = () => {
  const { slug = "" } = useParams();
  const [selectedAspectId, setSelectedAspectId] = useState<string>("");
  const [reviewText, setReviewText] = useState("");
  const [title, setTitle] = useState("");
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const auth = useOptionalAuth();
  const { data: aspectsMeta } = useAspects();
  const { data, isLoading, isError, refetch } = useProductDetail(slug, {
    aspect: selectedAspectId || undefined,
    limit: 50,
    offset: 0,
  });
  const submitReviewMutation = useSubmitReview(slug);

  const product = data?.product;
  const insights = data?.insights;
  const reviews = data?.reviews ?? [];
  const totalFilteredReviews = data?.total_filtered_reviews ?? reviews.length;

  const selectedAspectInsight = useMemo<AspectInsightOut | undefined>(
    () => insights?.aspects.find((item) => item.aspect_id === selectedAspectId),
    [insights, selectedAspectId],
  );

  const submitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reviewText.trim() || !auth?.token || !auth.user || submitReviewMutation.isPending) return;
    setSubmissionError(null);
    setSubmitSuccess(false);
    try {
      await submitReviewMutation.mutateAsync({
        title: title.trim() || undefined,
        content: reviewText.trim(),
      });
      setSubmitSuccess(true);
      setReviewText("");
      setTitle("");
    } catch (error) {
      setSubmissionError(
        error instanceof Error
          ? error.message.replace(/^\[\d+\]\s*/, "")
          : "Không thể gửi đánh giá lúc này. Vui lòng thử lại.",
      );
    }
  };

  const jumpToReviews = () =>
    document.getElementById("customer-reviews")?.scrollIntoView({ behavior: "smooth", block: "start" });

  if (isLoading) {
    return (
      <div className="storefront-page detail-page">
        <header className="store-header">
          <Link to="/" className="store-brand" aria-label="TriageTech, về trang chủ">
            <span className="store-brand-mark"><ShieldCheck /></span>
            <span><strong>TriageTech</strong><small>Đánh giá AI ABSA</small></span>
          </Link>
          <Link className="store-back-link" to="/"><ArrowLeft /> Cửa hàng</Link>
          <StoreHeaderActions />
        </header>
        <main className="store-container detail-container">
          <div className="catalog-empty" role="status">
            <Sparkles />
            <h3>Đang tải dữ liệu sản phẩm và phân tích AI...</h3>
            <p>Vui lòng chờ trong giây lát.</p>
          </div>
        </main>
      </div>
    );
  }

  if (isError || !product || !insights) {
    return (
      <div className="storefront-page detail-page">
        <header className="store-header">
          <Link to="/" className="store-brand" aria-label="TriageTech, về trang chủ">
            <span className="store-brand-mark"><ShieldCheck /></span>
            <span><strong>TriageTech</strong><small>Đánh giá AI ABSA</small></span>
          </Link>
          <Link className="store-back-link" to="/"><ArrowLeft /> Cửa hàng</Link>
          <StoreHeaderActions />
        </header>
        <main className="store-container detail-container">
          <div className="catalog-empty">
            <AlertCircle />
            <h3>Không tìm thấy sản phẩm hoặc mất kết nối</h3>
            <p>Sản phẩm không tồn tại hoặc máy chủ đang bận.</p>
            <div className="detail-error-actions">
              <Link className="button-primary" to="/">Về cửa hàng</Link>
              <button type="button" className="button-outline" onClick={() => refetch()}>
                Thử lại
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const satisfactionPct = Math.round(insights.satisfaction_rate * 100);
  const topAspect = insights.top_ranked_aspects[0];
  const loginReturnUrl = `/login?next=${encodeURIComponent(`/products/${product.slug}`)}`;
  const registerReturnUrl = `/register?next=${encodeURIComponent(`/products/${product.slug}`)}`;

  return (
    <div className="storefront-page detail-page">
      <header className="store-header">
        <Link to="/" className="store-brand" aria-label="TriageTech, về trang chủ">
          <span className="store-brand-mark"><ShieldCheck /></span>
          <span>
            <strong>TriageTech</strong>
            <small>Đánh giá AI ABSA</small>
          </span>
        </Link>
        <Link className="store-back-link" to="/">
          <ArrowLeft /> Cửa hàng
        </Link>
        <StoreHeaderActions />
      </header>

      <main className="store-container detail-container">
        <nav className="breadcrumbs" aria-label="Điều hướng">
          <Link to="/">Cửa hàng</Link>
          <ChevronRight />
          <span>{product.category_name}</span>
          <ChevronRight />
          <span aria-current="page">{product.name}</span>
        </nav>

        <section className="product-showcase">
          <div className="detail-visual">
            <ProductVisual product={product} large />
          </div>
          <div className="product-information">
            <div className="product-info-top">
              <div className="product-title-block">
                <h1>{product.name}</h1>
                <div className="detail-price">{money(product.price)}</div>
              </div>
              <div className="product-meta">
                <span className="meta-category">{product.category_name}</span>
                <span>SKU: {product.sku}</span>
                <span className="stock-indicator">
                  <i /> Còn {product.stock} sản phẩm
                </span>
              </div>
            </div>
            <p className="product-long-description">{product.description}</p>
            <div className="product-info-bottom">
              <div className="detail-assurances">
                <span><Package /> Hàng chính hãng</span>
                <span><Truck /> Giao hàng toàn quốc</span>
              </div>
              <div className="detail-actions">
                <button className="button-primary" type="button" onClick={jumpToReviews}>
                  <MessageSquareText /> Viết đánh giá của bạn
                </button>
              </div>
              <div className="evaluation-strip">
                <div>
                  <strong>{satisfactionPct}% khách hàng hài lòng</strong>
                  <span>{insights.total_reviews} bình luận đã phân tích AI</span>
                </div>
                <span className="evaluation-leader">
                  {topAspect
                    ? `Nổi bật nhất: #${topAspect.rank} ${topAspect.name_vi}`
                    : "Đang tổng hợp khía cạnh AI"}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="insights-panel" id="ai-insights" aria-labelledby="insights-title">
          <div className="insights-header">
            <div className="insights-title">
              <div>
                <span className="section-kicker">KHÁCH HÀNG ĐÁNH GIÁ</span>
                <h2 id="insights-title">Phân tích bởi AI ABSA</h2>
              </div>
            </div>
            <div className="satisfaction-summary">
              <strong>{satisfactionPct}%</strong>
              <span>Tích cực</span>
            </div>
          </div>

          <div
            className="sentiment-bar"
            role="img"
            aria-label={`${insights.positive_review_count} tích cực, ${insights.neutral_review_count} trung tính, ${insights.negative_review_count} tiêu cực`}
          >
            {insights.total_reviews > 0 ? (
              <>
                <span className="bar-positive" style={{ flex: insights.positive_review_count }} />
                <span className="bar-neutral" style={{ flex: insights.neutral_review_count }} />
                <span className="bar-negative" style={{ flex: insights.negative_review_count }} />
              </>
            ) : (
              <span className="bar-neutral" style={{ flex: 1 }} />
            )}
          </div>

          <div className="sentiment-legend">
            <span><i className="legend-positive" />{insights.positive_review_count} tích cực</span>
            <span><i className="legend-neutral" />{insights.neutral_review_count} trung tính</span>
            <span><i className="legend-negative" />{insights.negative_review_count} tiêu cực</span>
            <span className="review-total">{insights.total_reviews} bình luận</span>
          </div>

          <div className="ai-summary-callout">
            <p>{insights.summary_text_vi}</p>
          </div>

          {insights.top_ranked_aspects.length > 0 ? (
            <div className="podium-grid">
              {insights.top_ranked_aspects.map((aspect, index) => {
                const rank = aspect.rank ?? index + 1;
                const ratioPct = Math.round(aspect.positive_ratio * 100);
                return (
                  <button
                    type="button"
                    className={`podium-card${rank === 1 ? " podium-card-first" : ""}`}
                    key={aspect.aspect_id}
                    onClick={() => {
                      setSelectedAspectId(aspect.aspect_id);
                      jumpToReviews();
                    }}
                    aria-label={`Lọc bình luận theo ${aspect.name_vi}`}
                  >
                    <div className="podium-top">
                      <span className={`podium-rank podium-rank-${rank}`}>
                        #{rank}
                        {rank === 1 ? " · Đánh giá cao nhất" : ""}
                      </span>
                      <span className="bayesian-score">Bayesian: {aspect.ranking_score.toFixed(3)}</span>
                    </div>
                    <h3>{aspect.name_vi}</h3>
                    <strong className="podium-metric">{ratioPct}% tích cực</strong>
                    <span className="podium-ratio">
                      {aspect.positive_count}/{aspect.total_mentions} lượt đề cập tích cực
                    </span>
                    {aspect.top_terms.length > 0 && (
                      <div className="keyword-list">
                        {aspect.top_terms.map((term) => (
                          <span key={term}>{term}</span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="podium-empty">
              Chưa có khía cạnh nào đạt ngưỡng từ 60% tích cực để xếp hạng Top 1–3.
            </div>
          )}

          {insights.aspects.length > 0 && (
            <>
              <div className="aspect-filter-section">
                <h3>Chọn khía cạnh để lọc bình luận liên quan</h3>
                <div className="aspect-filter-pills" role="group" aria-label="Lọc bình luận theo khía cạnh">
                  <button
                    type="button"
                    className={`aspect-filter-pill${selectedAspectId === "" ? " is-active" : ""}`}
                    onClick={() => setSelectedAspectId("")}
                    aria-pressed={selectedAspectId === ""}
                  >
                    Tất cả ({insights.total_reviews})
                  </button>
                  {insights.aspects.map((aspect) => (
                    <button
                      type="button"
                      key={aspect.aspect_id}
                      className={`aspect-filter-pill aspect-tone-${aspect.sentiment_summary}${selectedAspectId === aspect.aspect_id ? " is-active" : ""}`}
                      onClick={() =>
                        setSelectedAspectId((current) =>
                          current === aspect.aspect_id ? "" : aspect.aspect_id,
                        )
                      }
                      aria-pressed={selectedAspectId === aspect.aspect_id}
                    >
                      <span>{getSummaryGlyph(aspect.sentiment_summary)}</span>
                      {aspect.rank ? `#${aspect.rank} ` : ""}
                      {aspect.name_vi} ({aspect.total_mentions})
                    </button>
                  ))}
                </div>
              </div>

              <div className="aspect-breakdowns">
                {insights.aspects.map((aspect) => (
                  <div className="breakdown-row" key={aspect.aspect_id}>
                    <strong>{aspect.name_vi}</strong>
                    <div
                      className="breakdown-track"
                      role="img"
                      aria-label={`${aspect.positive_count} tích cực, ${aspect.neutral_count} trung tính, ${aspect.negative_count} tiêu cực`}
                    >
                      <span className="bar-positive" style={{ flex: aspect.positive_count }} />
                      <span className="bar-neutral" style={{ flex: aspect.neutral_count }} />
                      <span className="bar-negative" style={{ flex: aspect.negative_count }} />
                    </div>
                    <span>
                      {aspect.positive_count} tích cực · {aspect.neutral_count} trung tính · {aspect.negative_count} tiêu cực
                    </span>
                    <div className="breakdown-keywords">
                      {aspect.top_terms.slice(0, 3).join(" · ")}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="review-workspace" id="customer-reviews">
          <div className="review-heading">
            <div>
              <span className="section-kicker">TIẾNG NÓI KHÁCH HÀNG</span>
              <h2>
                Bình luận của khách hàng <span>· {totalFilteredReviews}</span>
              </h2>
            </div>
            {selectedAspectId && (
              <button
                type="button"
                className="active-review-filter"
                onClick={() => setSelectedAspectId("")}
              >
                Đang lọc: {selectedAspectInsight?.name_vi ?? getAspectDisplayName(selectedAspectId, aspectsMeta)}{" "}
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>

          <div className="review-list-column">
            <div className="review-cards">
              {reviews.map((review) => {
                const sentiment: Sentiment = review.sentiment_label ?? "neutral";
                return (
                  <article className="review-card" key={review.id}>
                    <div className="review-card-head">
                      <div className="review-author">
                        <span className="review-avatar">{getAuthorInitials(review.author_name)}</span>
                        <span>
                          <strong>{review.author_name}</strong>
                          <small>{formatDate(review.created_at)}</small>
                        </span>
                      </div>
                      <span className={`review-sentiment sentiment-${sentiment}`}>
                        <i />
                        {SENTIMENT_LABELS[sentiment]}
                      </span>
                    </div>
                    {review.title && <h4 className="review-card-title">{review.title}</h4>}
                    <p className="review-content">{review.content}</p>
                    <div className="review-card-foot">
                      {review.aspects.length > 0 ? (
                        review.aspects.map((item, idx) => (
                          <span
                            key={`${item.aspect}-${idx}`}
                            className={`review-aspect sentiment-${item.sentiment}`}
                          >
                            {getAspectDisplayName(item.aspect, aspectsMeta)} ({SENTIMENT_LABELS[item.sentiment]})
                          </span>
                        ))
                      ) : (
                        <span className="review-aspect sentiment-neutral">Thắc mắc chung</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            {reviews.length === 0 && (
              <p className="review-empty">Chưa có bình luận nào cho bộ lọc này.</p>
            )}
          </div>

          <aside className="review-form-card">
            <div className="review-form-heading">
              <span className="review-form-icon"><MessageSquareText /></span>
              <div>
                <h2>Viết đánh giá của bạn</h2>
                {auth?.user && (
                  <span className="customer-badge">
                    <UserRound /> {auth.user.full_name}
                  </span>
                )}
              </div>
            </div>
            <p className="review-form-note">
              Chia sẻ cảm nhận thực tế sau khi sử dụng sản phẩm để giúp cộng đồng tham khảo.
            </p>
            {auth?.user ? (
              <>
                <form onSubmit={submitReview}>
                  <label htmlFor="review-title">
                    Tiêu đề <span>(tùy chọn)</span>
                  </label>
                  <input
                    id="review-title"
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      if (submitSuccess) setSubmitSuccess(false);
                    }}
                    placeholder="Tóm tắt trải nghiệm của bạn"
                    maxLength={200}
                  />
                  <label htmlFor="review-content">Nội dung bình luận</label>
                  <textarea
                    id="review-content"
                    value={reviewText}
                    onChange={(event) => {
                      setReviewText(event.target.value);
                      if (submitSuccess) setSubmitSuccess(false);
                    }}
                    placeholder="Chia sẻ trải nghiệm sử dụng của bạn..."
                    rows={4}
                    maxLength={5000}
                    required
                  />
                  <div className="review-char-count">{reviewText.length} / 5000</div>
                  <button
                    className="button-primary review-submit"
                    type="submit"
                    disabled={!reviewText.trim() || submitReviewMutation.isPending}
                  >
                    {submitReviewMutation.isPending ? "Đang gửi…" : "Gửi đánh giá"} <ArrowRight />
                  </button>
                </form>
                {submissionError && (
                  <p className="review-error" role="alert">
                    {submissionError}
                  </p>
                )}
                {submitSuccess && (
                  <div className="review-submit-success" role="status">
                    <BadgeCheck />
                    <span>Cảm ơn bạn đã gửi đánh giá! Phản hồi của bạn đã được hiển thị.</span>
                  </div>
                )}
              </>
            ) : (
              <div className="review-login-prompt">
                <span><LockKeyhole /></span>
                <h3>Đăng nhập để gửi đánh giá</h3>
                <p>Chia sẻ cảm nhận sử dụng thực tế của bạn để giúp cộng đồng lựa chọn tốt hơn.</p>
                <Link className="button-primary" to={loginReturnUrl}>
                  Đăng nhập <ArrowRight />
                </Link>
                <Link className="review-register-link" to={registerReturnUrl}>
                  Tạo tài khoản mới
                </Link>
              </div>
            )}
          </aside>
        </section>

        <footer className="store-footer">
          <span>© 2026 TriageTech</span>
          <Link to="/">
            Quay lại cửa hàng <ArrowRight />
          </Link>
        </footer>
      </main>
    </div>
  );
};
