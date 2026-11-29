import React, { useMemo, useState } from "react";
import "../storefront.css";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Cpu,
  Laptop,
  LogOut,
  Search,
  ShieldCheck,
  Smartphone,
  UserRound,
  X,
} from "lucide-react";
import { useCategories, useProducts } from "../api/hooks";
import type { CategoryOut, ProductOut, ProductSummaryOut } from "../api/schema";
import { useOptionalAuth } from "../lib/auth";

const sortOptions = [
  { value: "satisfaction", label: "Tỷ lệ hài lòng cao nhất" },
  { value: "price", label: "Giá thấp đến cao" },
  { value: "reviews", label: "Nhiều đánh giá nhất" },
];

export const money = (amount: number): string => `$${amount.toLocaleString("en-US")}`;

function renderCategoryIcon(iconName: string, className?: string) {
  switch (iconName) {
    case "smartphone":
      return <Smartphone aria-hidden="true" className={className} />;
    case "laptop":
      return <Laptop aria-hidden="true" className={className} />;
    default:
      return <Cpu aria-hidden="true" className={className} />;
  }
}

export function getSatisfactionToneClass(rate: number): string {
  const percent = Math.round(rate * 100);
  if (percent >= 60) return "sentiment-positive";
  if (percent >= 35) return "sentiment-mixed";
  return "sentiment-negative";
}

export const StoreHeaderActions: React.FC = () => {
  const auth = useOptionalAuth();
  const navigate = useNavigate();
  const user = auth?.user;

  return (
    <nav className="store-header-actions" aria-label="Tài khoản">
      {user?.role === "admin" && (
        <Link className="store-admin-link" to="/admin/inbox">
          <BarChart3 /> <span>Quản trị Triage</span>
        </Link>
      )}
      {user ? (
        <div className="header-user">
          <span className="header-avatar" aria-hidden="true">
            <UserRound />
          </span>
          <span className="header-user-copy">
            <strong>{user.full_name}</strong>
            <small>{user.role === "admin" ? "Quản trị" : "Khách hàng"}</small>
          </span>
          <button
            className="header-logout"
            type="button"
            aria-label="Đăng xuất"
            title="Đăng xuất"
            onClick={() => {
              auth?.logout();
              navigate("/");
            }}
          >
            <LogOut />
          </button>
        </div>
      ) : (
        <>
          <Link className="store-login-link" to="/login">
            Đăng nhập
          </Link>
          <Link className="store-register-link" to="/register">
            Đăng ký
          </Link>
        </>
      )}
    </nav>
  );
};

export const ProductVisual: React.FC<{
  product: Pick<ProductOut, "name" | "image_url" | "category_slug">;
  large?: boolean;
}> = ({ product, large = false }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (product.image_url && !imgFailed) {
    return (
      <img
        className={`product-art-image${large ? " product-art-image-large" : ""}`}
        src={product.image_url}
        alt={product.name}
        onError={() => setImgFailed(true)}
      />
    );
  }

  const kind =
    product.category_slug === "smartphones"
      ? "phone"
      : product.category_slug === "laptops"
        ? "laptop"
        : "accessory";
  const Icon = kind === "phone" ? Smartphone : kind === "laptop" ? Laptop : Cpu;

  return (
    <div
      className={`product-art product-art-${kind}${large ? " product-art-large" : ""}`}
      aria-hidden="true"
    >
      <span className="product-art-orbit" />
      <span className="product-art-icon">
        <Icon strokeWidth={1.2} />
      </span>
      <span className="product-art-glow" />
    </div>
  );
};

export const StorefrontPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("satisfaction");

  const { data: categories = [] } = useCategories();
  const {
    data: productList,
    isLoading,
    isError,
    refetch,
  } = useProducts({
    category: selectedCategory || undefined,
    q: search.trim() || undefined,
    limit: 50,
    offset: 0,
  });

  const totalCatalogProducts = useMemo(
    () =>
      categories.length > 0
        ? categories.reduce((sum, cat) => sum + (cat.product_count ?? 0), 0)
        : productList?.total ?? 0,
    [categories, productList],
  );

  const sortedProducts = useMemo(() => {
    const items: ProductSummaryOut[] = [...(productList?.items ?? [])];
    return items.sort((a, b) => {
      if (sort === "price") return a.price - b.price;
      if (sort === "reviews") return b.total_reviews - a.total_reviews;
      return b.satisfaction_rate - a.satisfaction_rate || b.total_reviews - a.total_reviews;
    });
  }, [productList, sort]);

  return (
    <div className="storefront-page">
      <header className="store-header">
        <Link to="/" className="store-brand" aria-label="TriageTech, về trang chủ">
          <span className="store-brand-mark">
            <ShieldCheck />
          </span>
          <span>
            <strong>TriageTech</strong>
            <small>Đánh giá AI ABSA</small>
          </span>
        </Link>
        <label className="store-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Tìm sản phẩm</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm điện thoại, laptop, phụ kiện..."
          />
          {search && (
            <button
              type="button"
              className="store-search-clear"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setSearch("")}
            >
              <X />
            </button>
          )}
        </label>
        <StoreHeaderActions />
      </header>
      <main className="store-container">
        <section className="store-hero">
          <div className="store-hero-copy">
            <h1>Chọn thiết bị công nghệ dựa trên đánh giá thực, phân tích bởi AI</h1>
            <p>
              Không điểm sao ảo. Mọi bình luận được AI tách khía cạnh, xếp hạng Top #1–#3 minh bạch và tự động chuyển thành ticket hỗ trợ khi có sự cố.
            </p>
          </div>
          <div className="store-hero-stats" aria-label="Thống kê cửa hàng">
            <div>
              <strong>{String(totalCatalogProducts || sortedProducts.length).padStart(2, "0")}</strong>
              <span>Sản phẩm công nghệ</span>
            </div>
            <div>
              <strong>M-ABSA</strong>
              <span>Bình luận thực tế</span>
            </div>
            <div>
              <strong>Top #1–#3</strong>
              <span>Xếp hạng Bayesian</span>
            </div>
          </div>
          <div className="hero-decoration" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </section>

        <section className="store-catalog" aria-labelledby="catalog-title">
          <div className="catalog-heading">
            <div>
              <span className="section-kicker">CỬA HÀNG CÔNG NGHỆ</span>
              <h2 id="catalog-title">Thiết bị được cộng đồng đánh giá</h2>
              <p>Khám phá những gì khách hàng thực sự quan tâm.</p>
            </div>
            <details className="sort-control">
              <summary
                aria-label={`Sắp xếp sản phẩm: ${sortOptions.find((option) => option.value === sort)?.label}`}
              >
                <span>Sắp xếp</span>
                <strong>{sortOptions.find((option) => option.value === sort)?.label}</strong>
                <ChevronDown aria-hidden="true" />
              </summary>
              <div className="sort-options" role="group" aria-label="Tùy chọn sắp xếp">
                {sortOptions.map((option) => (
                  <button
                    type="button"
                    className="sort-option"
                    key={option.value}
                    aria-pressed={sort === option.value}
                    onClick={(event) => {
                      setSort(option.value);
                      event.currentTarget.closest("details")?.removeAttribute("open");
                    }}
                  >
                    <span>{option.label}</span>
                    {sort === option.value && <Check aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </details>
          </div>

          <div className="catalog-toolbar">
            <div className="category-pills" role="group" aria-label="Lọc danh mục">
              <button
                type="button"
                className={`category-pill${selectedCategory === "" ? " is-active" : ""}`}
                aria-pressed={selectedCategory === ""}
                onClick={() => setSelectedCategory("")}
              >
                Tất cả <span>{totalCatalogProducts}</span>
              </button>
              {categories.map((cat: CategoryOut) => (
                <button
                  type="button"
                  key={cat.slug}
                  className={`category-pill${selectedCategory === cat.slug ? " is-active" : ""}`}
                  aria-pressed={selectedCategory === cat.slug}
                  onClick={() => setSelectedCategory(cat.slug)}
                >
                  {renderCategoryIcon(cat.icon)}
                  {cat.name} <span>{cat.product_count}</span>
                </button>
              ))}
            </div>
            <span className="result-count">
              Hiển thị <strong>{sortedProducts.length}</strong> sản phẩm
            </span>
          </div>

          {isLoading ? (
            <div className="product-grid" aria-busy="true" aria-label="Đang tải danh sách sản phẩm">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div className="product-card store-skeleton-card" key={idx}>
                  <div className="product-visual store-skeleton-block" />
                  <div className="product-card-content">
                    <div className="store-skeleton-line is-title" />
                    <div className="store-skeleton-line" />
                    <div className="store-skeleton-line is-short" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="catalog-empty">
              <AlertCircle />
              <h3>Không thể tải danh mục sản phẩm</h3>
              <p>Vui lòng kiểm tra kết nối máy chủ Backend và thử lại.</p>
              <button type="button" className="button-outline store-retry-btn" onClick={() => refetch()}>
                Thử lại
              </button>
            </div>
          ) : (
            <>
              <div className="product-grid">
                {sortedProducts.map((product) => {
                  const satisfactionPct = Math.round(product.satisfaction_rate * 100);
                  const topAspects = product.top_ranked_aspects.slice(0, 2);

                  return (
                    <article className="product-card" key={product.slug}>
                      <Link
                        to={`/products/${product.slug}`}
                        className="product-visual-link"
                        aria-label={`Xem phân tích ${product.name}`}
                      >
                        <div className="product-visual">
                          <ProductVisual product={product} />
                          <span className="product-category-tag">{product.category_name}</span>
                          <span className={`satisfaction-tag ${getSatisfactionToneClass(product.satisfaction_rate)}`}>
                            <span className="sentiment-dot" />
                            {product.total_reviews > 0 ? `${satisfactionPct}% tích cực` : "Chưa có đánh giá"}
                          </span>
                        </div>
                      </Link>
                      <div className="product-card-content">
                        <div className="product-title-row">
                          <h3>
                            <Link to={`/products/${product.slug}`}>{product.name}</Link>
                          </h3>
                          <span className="product-sku">{product.sku}</span>
                        </div>
                        <p className="product-description">{product.short_description}</p>
                        <div className="product-aspects">
                          {topAspects.length > 0 ? (
                            topAspects.map((aspect, index) => (
                              <span
                                className={`aspect-rank rank-${aspect.rank ?? index + 1}`}
                                key={aspect.aspect_id}
                              >
                                <b>#{aspect.rank ?? index + 1}</b> {aspect.name_vi} ·{" "}
                                {Math.round(aspect.positive_ratio * 100)}%
                              </span>
                            ))
                          ) : (
                            <span className="aspect-rank aspect-rank-muted">
                              Đang theo dõi phản hồi AI
                            </span>
                          )}
                        </div>
                        <div className="product-card-footer">
                          <div>
                            <strong>{money(product.price)}</strong>
                            <span>Còn {product.stock} sản phẩm</span>
                          </div>
                          <Link to={`/products/${product.slug}`} className="analysis-link">
                            {product.total_reviews} đánh giá <ArrowRight />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {sortedProducts.length === 0 && (
                <div className="catalog-empty">
                  <Search />
                  <h3>Không tìm thấy sản phẩm</h3>
                  <p>Thử một từ khóa khác hoặc chọn danh mục khác.</p>
                </div>
              )}
            </>
          )}
        </section>

        <footer className="store-footer">
          <span>© 2026 TriageTech</span>
          <span>Minh bạch hơn với AI phân tích đánh giá theo khía cạnh.</span>
          <a href="#catalog-title">
            Lên đầu trang <ArrowRight />
          </a>
        </footer>
      </main>
    </div>
  );
};
