import React, { useEffect, useState } from "react";
import "../storefront.css";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Check, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useAuth } from "../lib/auth";

function getSafeReturnPath(nextParam: string | null, stateFrom?: string): string | null {
  const candidate = nextParam || stateFrom || null;
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return null;
  }
  return candidate;
}

export const AuthPage: React.FC<{ mode: "login" | "register" }> = ({ mode }) => {
  const isRegister = mode === "register";
  const { user, login, register, isBusy, error, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");

  const stateFrom = (location.state as { from?: string } | null)?.from;
  const returnTo = getSafeReturnPath(searchParams.get("next"), stateFrom);

  useEffect(() => {
    setFormError("");
    clearError();
  }, [mode, clearError]);

  if (user) {
    return <Navigate to={returnTo || (user.role === "admin" ? "/admin/inbox" : "/")} replace />;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (isRegister && password !== confirmPassword) {
      setFormError("Mật khẩu xác nhận chưa khớp.");
      return;
    }
    try {
      const authenticatedUser = isRegister
        ? await register({ full_name: name.trim(), email: email.trim(), password })
        : await login({ email: email.trim(), password });
      navigate(returnTo || (authenticatedUser.role === "admin" ? "/admin/inbox" : "/"), { replace: true });
    } catch {
      /* API error is shown inline below the form via AuthContext error state. */
    }
  };

  const nextQuery = returnTo ? `?next=${encodeURIComponent(returnTo)}` : "";

  return (
    <main className="auth-page">
      <Link to="/" className="auth-brand auth-brand-mobile">
        <span className="store-brand-mark"><ShieldCheck /></span>
        <span>
          <strong>TriageTech</strong>
          <small>Đánh giá AI ABSA</small>
        </span>
      </Link>
      <section className="auth-card">
        <aside className="auth-brand-panel">
          <Link to="/" className="auth-brand auth-brand-inline">
            <span className="store-brand-mark"><ShieldCheck /></span>
            <span>
              <strong>TriageTech</strong>
              <small>Đánh giá AI ABSA</small>
            </span>
          </Link>
          <div className="auth-panel-body">
            <h1>Đánh giá minh bạch hơn với AI ABSA</h1>
            <p>Tìm hiểu cảm nhận thực của khách hàng — theo từng khía cạnh.</p>
            <ul>
              <li><Check /> Phân tích cảm xúc theo từng khía cạnh</li>
              <li><Check /> Xếp hạng Top #1–#3, không điểm sao ảo</li>
              <li><Check /> Tự động định tuyến sự cố tới đội hỗ trợ</li>
            </ul>
          </div>
          <div className="auth-panel-decoration" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </aside>
        <div className="auth-form-panel">
          <span className="section-kicker">TÀI KHOẢN TRIAGETECH</span>
          <h2>{isRegister ? "Tạo tài khoản khách hàng" : "Đăng nhập"}</h2>
          <p className="auth-subtitle">
            {isRegister
              ? "Tham gia cộng đồng đánh giá công nghệ minh bạch."
              : "Đăng nhập để viết bình luận hoặc truy cập cổng quản trị."}
          </p>
          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <div className="auth-field">
                <label htmlFor="auth-name">Họ và tên</label>
                <input
                  id="auth-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  placeholder="Nguyễn Minh Anh"
                  required
                  minLength={2}
                />
              </div>
            )}
            <div className="auth-field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="ban@email.com"
                required
              />
            </div>
            <div className="auth-field">
              <label htmlFor="auth-password">Mật khẩu</label>
              <div className="password-input">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  placeholder={isRegister ? "Tối thiểu 6 ký tự" : "Nhập mật khẩu"}
                  minLength={isRegister ? 6 : 1}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>
            {isRegister && (
              <div className="auth-field">
                <label htmlFor="auth-confirm">Xác nhận mật khẩu</label>
                <input
                  id="auth-confirm"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                  minLength={6}
                  maxLength={128}
                  required
                />
              </div>
            )}
            {(formError || error) && (
              <div className="auth-error" role="alert">
                <AlertCircle />
                {formError || error}
              </div>
            )}
            <button className="button-primary auth-submit" type="submit" disabled={isBusy}>
              {isBusy ? "Đang xử lý…" : isRegister ? "Đăng ký tài khoản" : "Đăng nhập"}
            </button>
          </form>
          {!isRegister && (
            <>
              <div className="auth-divider">
                <span />
                Hoặc chọn tài khoản demo nhanh
                <span />
              </div>
              <div className="demo-account-grid">
                <button
                  type="button"
                  onClick={() => {
                    setEmail("customer@triage.shop");
                    setPassword("Customer@123");
                  }}
                >
                  <strong>Khách hàng</strong>
                  <span>customer@triage.shop</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("admin@triage.shop");
                    setPassword("Admin@123");
                  }}
                >
                  <strong>Quản trị viên</strong>
                  <span>admin@triage.shop</span>
                </button>
              </div>
              <p className="demo-hint">Chọn tài khoản demo để điền sẵn thông tin đăng nhập thử nghiệm.</p>
            </>
          )}
          <div className="auth-form-footer">
            {isRegister ? (
              <>
                Đã có tài khoản? <Link to={`/login${nextQuery}`}>Đăng nhập</Link>
              </>
            ) : (
              <>
                Chưa có tài khoản? <Link to={`/register${nextQuery}`}>Đăng ký ngay</Link>
              </>
            )}
            <Link to="/" className="auth-back-link">
              <ArrowLeft /> Quay lại cửa hàng
            </Link>
          </div>
        </div>
      </section>
      <p className="auth-legal">Đăng nhập an toàn · Phiên làm việc được xác thực bằng JWT</p>
    </main>
  );
};
