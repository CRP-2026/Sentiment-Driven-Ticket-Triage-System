import React, { useMemo, useState } from "react";
import "../storefront.css";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BarChart3, Check, ChevronDown, Cpu, Laptop, LogOut, Search, Smartphone, UserRound } from "lucide-react";
import { useOptionalAuth } from "../lib/auth";

type CatalogProduct = {
  slug: string; name: string; category: string; price: number; sku: string; stock: number; satisfaction: number; reviews: number; description: string; aspects: string[]; kind: "phone" | "laptop" | "accessory";
};

const products: CatalogProduct[] = [
  { slug: "aerophone-pro-256", name: "AeroPhone Pro 256GB", category: "Điện thoại", price: 749, sku: "PH-AERO-256", stock: 18, satisfaction: 73, reviews: 11, description: "Flagship camera 50MP, bộ nhớ 256GB và cảm biến vân tay siêu nhạy.", aspects: ["Chất lượng sản phẩm · 78%", "Vận chuyển & Giao hàng · 75%"], kind: "phone" },
  { slug: "nova-5g-lite-128", name: "Nova 5G Lite 128GB", category: "Điện thoại", price: 379, sku: "PH-NOVA-128", stock: 32, satisfaction: 82, reviews: 11, description: "Smartphone 5G tầm trung tối ưu pin và chi phí cho nhu cầu hàng ngày.", aspects: ["Chất lượng sản phẩm · 82%", "Thắc mắc chung · 67%"], kind: "phone" },
  { slug: "zenith-ultra-5g-512", name: "Zenith Ultra 5G 512GB", category: "Điện thoại", price: 899, sku: "PH-ZEN-512", stock: 12, satisfaction: 70, reviews: 10, description: "Flagship khung kim loại, màn hình OLED 120Hz sắc nét.", aspects: ["Chất lượng sản phẩm · 70%"], kind: "phone" },
  { slug: "chromeflip-book-14", name: "ChromeFlip Book 14 2-in-1", category: "Laptop", price: 469, sku: "LP-CFLIP-14", stock: 24, satisfaction: 80, reviews: 10, description: "Laptop gập 360 độ gọn nhẹ, khởi động nhanh cho học tập và văn phòng.", aspects: ["Chất lượng sản phẩm · 80%", "Dịch vụ khách hàng · 67%"], kind: "laptop" },
  { slug: "ultrabook-air-13", name: "UltraBook Air 13", category: "Laptop", price: 999, sku: "LP-UAIR-13", stock: 15, satisfaction: 85, reviews: 10, description: "Laptop siêu mỏng 1,1kg với thời lượng pin đến 10 giờ.", aspects: ["Chất lượng sản phẩm · 85%", "Vận chuyển · 75%"], kind: "laptop" },
  { slug: "prowork-studio-15", name: "ProWork Studio 15", category: "Laptop", price: 1399, sku: "LP-PRO-15", stock: 9, satisfaction: 72, reviews: 10, description: "Máy trạm di động cho lập trình và sáng tạo nội dung.", aspects: ["Chất lượng sản phẩm · 72%"], kind: "laptop" },
  { slug: "shieldglass-kit", name: "ShieldGlass Case & Screen Protector Kit", category: "Phụ kiện & Thiết bị", price: 29, sku: "AC-SHD-01", stock: 65, satisfaction: 80, reviews: 10, description: "Bộ ốp chống sốc và kính cường lực bảo vệ màn hình chống trầy xước.", aspects: ["Vận chuyển & Giao hàng · 83%", "Chất lượng sản phẩm · 75%"], kind: "accessory" },
  { slug: "tactile-pro-keyboard", name: "Tactile Pro Keyboard & Trackpad", category: "Phụ kiện & Thiết bị", price: 119, sku: "AC-KBD-PRO", stock: 28, satisfaction: 89, reviews: 10, description: "Bàn phím không dây có đèn nền và trackpad mượt mà.", aspects: ["Chất lượng sản phẩm · 89%"], kind: "accessory" },
];

const categories = ["Tất cả", "Điện thoại", "Laptop", "Phụ kiện & Thiết bị"];
const sortOptions = [
  { value: "satisfaction", label: "Tỷ lệ hài lòng cao nhất" },
  { value: "price", label: "Giá thấp đến cao" },
  { value: "reviews", label: "Nhiều đánh giá nhất" },
];
const money = (amount: number) => `$${amount.toLocaleString("en-US")}`;

export const StoreHeaderActions: React.FC = () => {
  const auth = useOptionalAuth();
  const navigate = useNavigate();
  const user = auth?.user;

  return <nav className="store-header-actions" aria-label="Tài khoản">
    {user?.role === "admin" && <Link className="store-admin-link" to="/admin/inbox"><BarChart3 /> <span>Quản trị Triage</span></Link>}
    {user ? <div className="header-user"><span className="header-avatar" aria-hidden="true"><UserRound /></span><span className="header-user-copy"><strong>{user.full_name}</strong><small>{user.role === "admin" ? "Quản trị" : "Khách hàng"}</small></span><button className="header-logout" type="button" aria-label="Đăng xuất" title="Đăng xuất" onClick={() => { auth?.logout(); navigate("/"); }}><LogOut /></button></div> : <><Link className="store-login-link" to="/login">Đăng nhập</Link><Link className="store-register-link" to="/register">Đăng ký</Link></>}
  </nav>;
};

function ProductArt({ product, large = false }: { product: CatalogProduct; large?: boolean }) {
  if (product.slug === "aerophone-pro-256") return <img className={`product-art-image${large ? " product-art-image-large" : ""}`} src="/aerophone-pro.png" alt="AeroPhone Pro màu xanh rêu, nhìn từ trước và sau" />;
  const Icon = product.kind === "phone" ? Smartphone : product.kind === "laptop" ? Laptop : Cpu;
  return <div className={`product-art product-art-${product.kind}${large ? " product-art-large" : ""}`} aria-hidden="true"><span className="product-art-orbit" /><span className="product-art-icon"><Icon strokeWidth={1.2} /></span><span className="product-art-glow" /></div>;
}

export const StorefrontPage: React.FC = () => {
  const [category, setCategory] = useState("Tất cả");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("satisfaction");
  const filteredProducts = useMemo(() => products.filter((product) => (category === "Tất cả" || product.category === category) && `${product.name} ${product.category} ${product.sku}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => sort === "price" ? a.price - b.price : sort === "reviews" ? b.reviews - a.reviews : b.satisfaction - a.satisfaction), [category, search, sort]);

  return <div className="storefront-page">
    <header className="store-header"><Link to="/" className="store-brand" aria-label="TriageTech, về trang chủ"><span><strong>TriageTech</strong><small>Đánh giá AI ABSA</small></span></Link>
      <label className="store-search"><Search aria-hidden="true" /><span className="sr-only">Tìm sản phẩm</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm điện thoại, laptop, phụ kiện..." /></label>
      <StoreHeaderActions />
    </header>
    <main className="store-container">
      <section className="store-hero"><div className="store-hero-copy"><h1>Chọn thiết bị công nghệ dựa trên đánh giá thực, phân tích bởi AI</h1><p>Không điểm sao ảo. Mọi bình luận được AI tách khía cạnh, xếp hạng Top #1–#3 minh bạch và tự động chuyển thành ticket hỗ trợ khi có sự cố.</p></div><div className="store-hero-stats" aria-label="Thống kê cửa hàng"><div><strong>08</strong><span>Sản phẩm công nghệ</span></div><div><strong>82</strong><span>Đánh giá thực tế</span></div><div><strong>Top #1–#3</strong><span>Xếp hạng Bayesian</span></div></div><div className="hero-decoration" aria-hidden="true"><span /><span /><span /></div></section>
      <section className="store-catalog" aria-labelledby="catalog-title"><div className="catalog-heading"><div><span className="section-kicker">CỬA HÀNG CÔNG NGHỆ</span><h2 id="catalog-title">Thiết bị được cộng đồng đánh giá</h2><p>Khám phá những gì khách hàng thực sự quan tâm.</p></div><details className="sort-control"><summary aria-label={`Sắp xếp sản phẩm: ${sortOptions.find((option) => option.value === sort)?.label}`}><span>Sắp xếp</span><strong>{sortOptions.find((option) => option.value === sort)?.label}</strong><ChevronDown aria-hidden="true" /></summary><div className="sort-options" role="group" aria-label="Tùy chọn sắp xếp">{sortOptions.map((option) => <button type="button" className="sort-option" key={option.value} aria-pressed={sort === option.value} onClick={(event) => { setSort(option.value); event.currentTarget.closest("details")?.removeAttribute("open"); }}><span>{option.label}</span>{sort === option.value && <Check aria-hidden="true" />}</button>)}</div></details></div>
        <div className="catalog-toolbar"><div className="category-pills" role="group" aria-label="Lọc danh mục">{categories.map((item, index) => { const Icon = index === 1 ? Smartphone : index === 2 ? Laptop : index === 3 ? Cpu : null; const count = index === 0 ? 8 : index === 1 ? 3 : index === 2 ? 3 : 2; return <button type="button" key={item} className={`category-pill${category === item ? " is-active" : ""}`} aria-pressed={category === item} onClick={() => setCategory(item)}>{Icon && <Icon aria-hidden="true" />}{item} <span>{count}</span></button>; })}</div><span className="result-count">Hiển thị <strong>{filteredProducts.length}</strong> sản phẩm</span></div>
        <div className="product-grid">{filteredProducts.map((product) => <article className="product-card" key={product.slug}><Link to={`/products/${product.slug}`} className="product-visual-link" aria-label={`Xem phân tích ${product.name}`}><div className="product-visual"><ProductArt product={product} /><span className="product-category-tag">{product.category}</span><span className={`satisfaction-tag ${product.satisfaction >= 80 ? "sentiment-positive" : "sentiment-mixed"}`}><span className="sentiment-dot" />{product.satisfaction}% tích cực</span></div></Link><div className="product-card-content"><div className="product-title-row"><h3><Link to={`/products/${product.slug}`}>{product.name}</Link></h3><span className="product-sku">{product.sku}</span></div><p className="product-description">{product.description}</p><div className="product-aspects">{product.aspects.slice(0, 2).map((aspect, index) => <span className={`aspect-rank rank-${index + 1}`} key={aspect}><b>#{index + 1}</b> {aspect}</span>)}</div><div className="product-card-footer"><div><strong>{money(product.price)}</strong><span>Còn {product.stock} sản phẩm</span></div><Link to={`/products/${product.slug}`} className="analysis-link">{product.reviews} đánh giá <ArrowRight /></Link></div></div></article>)}</div>
        {filteredProducts.length === 0 && <div className="catalog-empty"><Search /><h3>Không tìm thấy sản phẩm</h3><p>Thử một từ khóa khác hoặc chọn danh mục khác.</p></div>}
      </section>
      <footer className="store-footer"><span>© 2026 TriageTech</span><span>Minh bạch hơn với AI phân tích đánh giá theo khía cạnh.</span><a href="#catalog-title">Lên đầu trang <ArrowRight /></a></footer>
    </main>
  </div>;
};

export { products, money, ProductArt };
export type { CatalogProduct };
