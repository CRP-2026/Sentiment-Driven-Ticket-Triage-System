import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, LockKeyhole, ShieldAlert } from "lucide-react";
import { useAuth } from "../lib/auth";

export const AdminAccessDeniedPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return <main className="access-denied-page"><section className="access-denied-card"><span className="access-denied-icon"><ShieldAlert /></span><span className="section-kicker">TRIAGETECH ADMIN</span><h1>Khu vực chỉ dành cho Quản trị viên</h1><p>{user ? "Tài khoản hiện tại không có quyền truy cập cổng quản trị Triage." : "Đăng nhập bằng tài khoản quản trị viên để truy cập cổng Triage."}</p><Link className="button-primary" to="/"> <ArrowLeft /> Về trang Cửa hàng</Link><button className="access-switch-account" type="button" onClick={() => { logout(); navigate("/login"); }}><LockKeyhole /> Đổi tài khoản Quản trị</button></section></main>;
};
