import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight, BadgeCheck, Check, ChevronRight, LockKeyhole, MessageSquareText, Package, ShieldCheck, Sparkles, Truck, UserRound } from "lucide-react";
import { api } from "../api/client";
import type { ReviewCreateResponse } from "../api/schema";
import { useOptionalAuth } from "../lib/auth";
import { money, ProductArt, products, StoreHeaderActions } from "./StorefrontPage";

type Sentiment = "positive" | "neutral" | "negative";
type Review = { initials: string; name: string; time: string; sentiment: Sentiment; content: string; aspect: string; warning?: boolean; ticket?: string };
const aspectInsights = [
  { name: "Chất lượng sản phẩm", percent: 78, counts: [7, 1, 1], ratio: "7/9 lượt đề cập tích cực", score: "0.727", terms: ["camera", "battery", "display", "fingerprint"] },
  { name: "Vận chuyển & Giao hàng", percent: 75, counts: [3, 0, 1], ratio: "3/4 lượt đề cập tích cực", score: "0.667", terms: ["delivery", "packaging"] },
  { name: "Thắc mắc chung", percent: 67, counts: [2, 1, 0], ratio: "2/3 lượt đề cập tích cực", score: "0.600", terms: ["setup", "price"] },
  { name: "Dịch vụ khách hàng", percent: 50, counts: [1, 1, 1], ratio: "1/3 lượt đề cập tích cực", score: "0.500", terms: ["support", "response"] },
  { name: "Hoàn tiền & Thanh toán", percent: 25, counts: [0, 1, 1], ratio: "1/2 lượt đề cập tiêu cực", score: "0.375", terms: ["refund", "charge"] },
];
const initialReviews: Review[] = [
  { initials: "MP", name: "Maya Patel", time: "2 giờ trước", sentiment: "positive", content: "I have been using this phone for more than a month and it's amazing. Camera quality is so awesome. I like its macro camera too. Battery performance is good. Fast charging helps me charge it in an hour. Display is crystal clear and bright.", aspect: "Chất lượng sản phẩm" },
  { initials: "AC", name: "Alex Chen", time: "5 giờ trước", sentiment: "negative", content: "My phone started having problems on the 8th day. The display stopped working and only the fingerprint sensor responds. Such a horrible experience — I need help urgently.", aspect: "Chất lượng sản phẩm", ticket: "Ticket #2 · CRITICAL" },
  { initials: "MP", name: "Maya Patel", time: "1 ngày trước", sentiment: "neutral", content: "Cáp sạc điện thoại và phích cắm USB. Không tai nghe.", aspect: "Chất lượng sản phẩm", warning: true },
];
const sentimentLabel: Record<Sentiment, string> = { positive: "Tích cực", neutral: "Trung tính", negative: "Tiêu cực" };

export const ProductDetailPage: React.FC = () => {
  const { slug = "aerophone-pro-256" } = useParams();
  const product = products.find((item) => item.slug === slug) ?? products[0];
  const [filter, setFilter] = useState("Tất cả");
  const auth = useOptionalAuth();
  const [reviewText, setReviewText] = useState("");
  const [title, setTitle] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<ReviewCreateResponse | null>(null);
  const [reviews, setReviews] = useState(initialReviews);
  const visibleReviews = useMemo(() => reviews.filter((review) => filter === "Tất cả" || review.aspect === filter), [filter, reviews]);
  const filteredCount = filter === "Tất cả" ? 11 + reviews.length - initialReviews.length : aspectInsights.find((aspect) => aspect.name === filter)?.counts.reduce((sum, count) => sum + count, 0) ?? 0;

  const submitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reviewText.trim() || !auth?.token || !auth.user) return;
    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const result = await api.post<ReviewCreateResponse>(`/store/products/${encodeURIComponent(product.slug)}/reviews`, { title: title.trim() || undefined, content: reviewText.trim() }, auth.token);
      const sentiment = result.review.sentiment_label ?? result.triage.sentiment_label ?? "neutral";
      const createdReview: Review = {
        initials: result.review.author_name.split(/\\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase(),
        name: result.review.author_name,
        time: "Vừa xong",
        sentiment,
        content: result.review.content,
        aspect: result.review.aspects[0]?.aspect ?? "Thắc mắc chung",
        ticket: `Ticket #${result.triage.ticket_id} · ${result.triage.priority_level.toUpperCase()}`,
      };
      setReviews((current) => [createdReview, ...current]);
      setTriageResult(result);
      setReviewText("");
      setTitle("");
    } catch (error) {
      setSubmissionError(error instanceof Error ? error.message.replace(/^\\[\\d+\\]\\s*/, "") : "Không thể gửi đánh giá lúc này. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };
  const pickSample = (sample: string) => { setReviewText(sample); setTitle(sample === "The screen stopped working after one week." ? "Display issue" : "My experience"); };
  const jumpToReviews = () => document.getElementById("customer-reviews")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return <div className="storefront-page detail-page"><header className="store-header"><Link to="/" className="store-brand" aria-label="TriageTech, về trang chủ"><span className="store-brand-mark"><ShieldCheck /></span><span><strong>TriageTech</strong><small>Đánh giá AI ABSA</small></span></Link><Link className="store-back-link" to="/"><ArrowLeft /> Cửa hàng</Link><StoreHeaderActions /></header>
    <main className="store-container detail-container"><nav className="breadcrumbs" aria-label="Điều hướng"><Link to="/">Cửa hàng</Link><ChevronRight /><span>{product.category}</span><ChevronRight /><span aria-current="page">{product.name}</span></nav>
      <section className="product-showcase"><div className="detail-visual"><ProductArt product={product} large /></div><div className="product-information"><div className="product-meta"><span className="meta-category">{product.category}</span><span>SKU: {product.sku}</span><span className="stock-indicator"><i /> Còn {product.stock} sản phẩm</span></div><h1>{product.name}</h1><div className="detail-price">{money(product.price)}</div><div className="evaluation-strip"><Sparkles /><div><strong>{product.satisfaction}% khách hàng hài lòng</strong><span>{product.reviews} bình luận đã phân tích AI</span></div><span className="evaluation-leader">Nổi bật nhất: #1 Chất lượng</span></div><p className="product-long-description">{product.name.startsWith("AeroPhone") ? "AeroPhone Pro 256GB kết hợp cụm camera độ phân giải cao, bộ nhớ lưu trữ lớn và tốc độ xử lý mượt mà cho công việc lẫn giải trí cả ngày dài." : product.description}</p><div className="detail-assurances"><span><Package /> Hàng chính hãng</span><span><Truck /> Giao hàng toàn quốc</span></div><div className="detail-actions"><button className="button-primary" type="button" onClick={jumpToReviews}><MessageSquareText /> Viết đánh giá của bạn</button><button className="button-outline" type="button" onClick={() => document.getElementById("ai-insights")?.scrollIntoView({ behavior: "smooth" })}>Xem phân tích AI <ArrowRight /></button></div></div></section>
      <section className="insights-panel" id="ai-insights" aria-labelledby="insights-title"><div className="insights-header"><div className="insights-title"><span className="insights-icon"><Sparkles /></span><div><span className="section-kicker">KHÁCH HÀNG ĐÁNH GIÁ</span><h2 id="insights-title">Phân tích bởi AI ABSA</h2><span className="no-stars-label"><ShieldCheck /> Đánh giá thuần AI · Không dùng sao</span></div></div><div className="satisfaction-summary"><strong>{product.satisfaction}%</strong><span>Tích cực</span></div></div><div className="sentiment-bar" role="img" aria-label="8 tích cực, 1 trung tính, 2 tiêu cực"><span className="bar-positive" style={{ flex: 8 }} /><span className="bar-neutral" style={{ flex: 1 }} /><span className="bar-negative" style={{ flex: 2 }} /></div><div className="sentiment-legend"><span><i className="legend-positive" />8 tích cực</span><span><i className="legend-neutral" />1 trung tính</span><span><i className="legend-negative" />2 tiêu cực</span><span className="review-total">11 bình luận</span></div>
        <div className="ai-summary-callout"><Sparkles /><p>Top khía cạnh được đánh giá cao: <strong>#1 Chất lượng sản phẩm (78% tích cực)</strong> và <strong>#2 Vận chuyển & Giao hàng (75% tích cực)</strong>. Cần lưu ý thêm về Dịch vụ khách hàng.</p></div>
        <div className="podium-grid">{aspectInsights.slice(0, 3).map((aspect, index) => <button type="button" className={`podium-card${index === 0 ? " podium-card-first" : ""}`} key={aspect.name} onClick={() => { setFilter(aspect.name); jumpToReviews(); }} aria-label={`Lọc bình luận theo ${aspect.name}`}><div className="podium-top"><span className={`podium-rank podium-rank-${index + 1}`}>#{index + 1}{index === 0 ? " · Đánh giá cao nhất" : ""}</span><span className="bayesian-score">Bayesian: {aspect.score}</span></div><h3>{aspect.name}</h3><strong className="podium-metric">{aspect.percent}% tích cực</strong><span className="podium-ratio">{aspect.ratio}</span><div className="keyword-list">{aspect.terms.map((term) => <span key={term}>{term}</span>)}</div></button>)}</div>
        <div className="aspect-filter-section"><h3>Chọn khía cạnh để lọc bình luận liên quan</h3><div className="aspect-filter-pills" role="group" aria-label="Lọc bình luận theo khía cạnh"><button type="button" className={`aspect-filter-pill${filter === "Tất cả" ? " is-active" : ""}`} onClick={() => setFilter("Tất cả")} aria-pressed={filter === "Tất cả"}>Tất cả (11)</button>{aspectInsights.map((aspect, index) => <button type="button" key={aspect.name} className={`aspect-filter-pill${filter === aspect.name ? " is-active" : ""} aspect-filter-${index}`} onClick={() => setFilter(aspect.name)} aria-pressed={filter === aspect.name}><span>{index < 2 ? "✓" : index === 2 ? "~" : "!"}</span>{index < 2 ? `#${index + 1} ` : ""}{aspect.name} ({aspect.counts.reduce((sum, count) => sum + count, 0)})</button>)}</div></div>
        <div className="aspect-breakdowns">{aspectInsights.map((aspect) => <div className="breakdown-row" key={aspect.name}><strong>{aspect.name}</strong><div className="breakdown-track" role="img" aria-label={`${aspect.counts[0]} tích cực, ${aspect.counts[1]} trung tính, ${aspect.counts[2]} tiêu cực`}><span className="bar-positive" style={{ flex: aspect.counts[0] }} /><span className="bar-neutral" style={{ flex: aspect.counts[1] }} /><span className="bar-negative" style={{ flex: aspect.counts[2] }} /></div><span>{aspect.counts[0]} tích cực · {aspect.counts[1]} trung tính · {aspect.counts[2]} tiêu cực</span><div className="breakdown-keywords">{aspect.terms.slice(0, 2).join(" · ")}</div></div>)}</div>
      </section>
      <section className="review-workspace" id="customer-reviews"><div className="review-list-column"><div className="review-heading"><div><span className="section-kicker">TIẾNG NÓI KHÁCH HÀNG</span><h2>Bình luận của khách hàng <span>· {filteredCount}</span></h2></div>{filter !== "Tất cả" && <button type="button" className="active-review-filter" onClick={() => setFilter("Tất cả")}>Đang lọc: {filter} <span aria-hidden="true">×</span></button>}</div><div className="review-cards">{visibleReviews.map((review, index) => <article className="review-card" key={`${review.name}-${review.time}-${index}`}><div className="review-card-head"><div className="review-author"><span className="review-avatar">{review.initials}</span><span><strong>{review.name}</strong><small>{review.time}</small></span></div><span className={`review-sentiment sentiment-${review.sentiment}`}><i />{sentimentLabel[review.sentiment]}</span></div><p className="review-content">{review.content}</p><div className="review-card-foot"><span className={`review-aspect sentiment-${review.sentiment}`}>{review.aspect} ({sentimentLabel[review.sentiment]})</span>{review.ticket && <span className="review-ticket-link"><Package /> {review.ticket}</span>}{review.warning && <span className="manual-review-tag"><AlertTriangle /> Cần duyệt thủ công</span>}{review.time === "Vừa xong" && <span className="review-new-tag"><Check /> Đã gửi</span>}</div></article>)}</div>{visibleReviews.length === 0 && <p className="review-empty">Chưa có bình luận thuộc khía cạnh này.</p>}</div>
        <aside className="review-form-card"><div className="review-form-heading"><span className="review-form-icon"><MessageSquareText /></span><div><h2>Viết đánh giá của bạn</h2>{auth?.user && <span className="customer-badge"><UserRound /> {auth.user.full_name}</span>}</div></div><p className="review-form-note">AI phân tích tốt nhất với tiếng Anh. Bình luận tiếng Việt vẫn được lưu và gắn nhãn cần duyệt thủ công.</p>{auth?.user && auth.token ? <><div className="sample-reviews"><span>Thử nhanh:</span><button type="button" onClick={() => pickSample("The camera quality is excellent and the battery lasts all day.")}>Khen chất lượng</button><button type="button" onClick={() => pickSample("The screen stopped working after one week.")}>Báo lỗi màn hình</button><button type="button" onClick={() => pickSample("I was charged twice for my order and need an urgent refund.")}>Trừ tiền 2 lần (Khẩn cấp)</button></div><form onSubmit={submitReview}><label htmlFor="review-title">Tiêu đề <span>(tùy chọn)</span></label><input id="review-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Tóm tắt trải nghiệm của bạn" maxLength={120} /><label htmlFor="review-content">Nội dung bình luận</label><textarea id="review-content" value={reviewText} onChange={(event) => setReviewText(event.target.value)} placeholder="Chia sẻ trải nghiệm sử dụng của bạn..." rows={4} maxLength={5000} required /><div className="review-char-count">{reviewText.length} / 5000</div><button className="button-primary review-submit" type="submit" disabled={!reviewText.trim() || isSubmitting}>{isSubmitting ? "Đang phân tích..." : "Gửi đánh giá & phân tích AI"} <ArrowRight /></button></form>{submissionError && <p className="review-error" role="alert">{submissionError}</p>}{triageResult && <div className="review-triage-result" role="status"><div><BadgeCheck /><strong>AI đã phân tích và tạo ticket #{triageResult.triage.ticket_id}</strong></div><p>Cảm xúc: {sentimentLabel[triageResult.triage.sentiment_label ?? "neutral"]} · Mức ưu tiên: {triageResult.triage.priority_level.toUpperCase()}</p>{auth.user.role === "admin" && <Link to="/admin/inbox">Mở trong hộp thư Admin <ArrowRight /></Link>}</div>}</> : <div className="review-login-prompt"><span><LockKeyhole /></span><h3>Đăng nhập để gửi đánh giá</h3><p>Đánh giá sẽ được AI phân tích và chuyển thành ticket hỗ trợ khi cần thiết.</p><Link className="button-primary" to="/login">Đăng nhập <ArrowRight /></Link><Link className="review-register-link" to="/register">Tạo tài khoản mới</Link></div>}</aside></section>
      <footer className="store-footer"><span>© 2026 TriageTech</span><Link to="/">Quay lại cửa hàng <ArrowRight /></Link></footer>
    </main>
  </div>;
};
