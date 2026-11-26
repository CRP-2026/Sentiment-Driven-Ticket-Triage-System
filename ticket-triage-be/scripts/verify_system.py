import json
import os
import tempfile


def run_rigorous_tests() -> None:
    with tempfile.TemporaryDirectory(prefix="triage_verify_") as tmp_dir:
        # Chạy lifespan thật (init_db + AUTO_SEED_DEMO + priority_queue) trên SQLite tạm cô lập.
        os.environ["TESTING"] = "false"
        os.environ["DB_URL"] = f"sqlite:///{tmp_dir}/verify.db"
        os.environ["MODEL_NAME"] = os.environ.get("VERIFY_MODEL_NAME", "mock")
        os.environ["AUTO_SEED_DEMO"] = "true"

        from starlette.testclient import TestClient

        from ticket_triage.api.main import app
        from ticket_triage.db.session import engine

        print("=" * 70)
        print("BẮT ĐẦU KIỂM THỬ TOÀN DIỆN HỆ THỐNG (E2E STOREFRONT + ADMIN TRIAGE)")
        print("=" * 70)

        try:
            with TestClient(app) as client:
                _run_e2e_checks(client)
        finally:
            engine.dispose()


def _run_e2e_checks(client: object) -> None:

        # 1. Kiểm tra /health & /meta/aspects
        print("\n[1] Kiểm tra /api/v1/health và /api/v1/meta/aspects:")
        res = client.get("/api/v1/health")
        assert res.status_code == 200, f"Lỗi health: {res.text}"
        health = res.json()
        print("   ✓ Health:", json.dumps(health, indent=2))
        assert "is_mock" in health
        assert "model_loaded" in health
        assert "queue_size" in health

        res = client.get("/api/v1/meta/aspects")
        assert res.status_code == 200
        meta_aspects = res.json()
        print(f"   ✓ Lấy được {len(meta_aspects)} khía cạnh: {[a['id'] for a in meta_aspects]}")

        # 2. Kiểm tra Auth RBAC (401 khi chưa đăng nhập, 403 cho customer, 200 cho admin)
        print("\n[2] Kiểm tra phân quyền JWT & RBAC:")
        assert client.get("/api/v1/tickets").status_code == 401
        print("   ✓ Chặn truy cập /tickets khi chưa đăng nhập -> HTTP 401")

        cust_login = client.post(
            "/api/v1/auth/login",
            json={"email": "customer@triage.shop", "password": "Customer@123"},
        )
        assert cust_login.status_code == 200, cust_login.text
        cust_headers = {"Authorization": f"Bearer {cust_login.json()['access_token']}"}
        assert client.get("/api/v1/tickets", headers=cust_headers).status_code == 403
        print("   ✓ Chặn customer vào /tickets -> HTTP 403 Forbidden")

        admin_login = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@triage.shop", "password": "Admin@123"},
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        me_res = client.get("/api/v1/auth/me", headers=admin_headers)
        assert me_res.status_code == 200 and me_res.json()["role"] == "admin"
        print("   ✓ Đăng nhập Admin JWT & /auth/me thành công")

        # 3. Kiểm tra Storefront Catalog & Amazon Top #1 · #2 · #3 Insights (Option A - 0 sao)
        print("\n[3] Kiểm tra Storefront Catalog & Top #1·#2·#3 Insights:")
        cats = client.get("/api/v1/store/categories")
        assert cats.status_code == 200 and len(cats.json()) >= 3
        prods = client.get("/api/v1/store/products")
        assert prods.status_code == 200 and prods.json()["total"] >= 8
        detail_res = client.get("/api/v1/store/products/aerophone-pro-256")
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert "star_rating" not in detail["product"]
        assert len(detail["insights"]["top_ranked_aspects"]) >= 1
        print(
            f"   ✓ Storefront có {prods.json()['total']} SP; AeroPhone satisfaction={detail['insights']['satisfaction_rate']}"
        )

        # 4. Kiểm tra luồng Customer gửi Review -> Admin Inbox nổi CRITICAL kèm Product Provenance
        print("\n[4] Kiểm tra luồng Review (Customer) -> Ticket (Admin Inbox):")
        rev_res = client.post(
            "/api/v1/store/products/aerophone-pro-256/reviews",
            headers=cust_headers,
            json={
                "title": "Urgent billing complaint",
                "content": "I was charged twice for my order and need an urgent refund immediately!",
            },
        )
        assert rev_res.status_code == 201, rev_res.text
        rev_body = rev_res.json()
        created_tid = rev_body["triage"]["ticket_id"]
        assert rev_body["triage"]["priority_level"] == "CRITICAL"

        admin_queue = client.get("/api/v1/tickets?limit=50", headers=admin_headers).json()
        matched = next((t for t in admin_queue["items"] if t["id"] == created_tid), None)
        assert matched is not None, "Ticket từ review phải xuất hiện trong Admin Queue"
        assert matched["source"] == "storefront_review"
        assert matched["product_name"] == "AeroPhone Pro 256GB"
        print(f"   ✓ Review tạo Ticket #{created_tid} (CRITICAL) có provenance '{matched['product_name']}'")

        # 5. Kiểm tra /stats/overview và /stats/aspects (với Admin token)
        print("\n[5] Kiểm tra /api/v1/stats/overview & /stats/aspects:")
        res_ov = client.get("/api/v1/stats/overview", headers=admin_headers)
        assert res_ov.status_code == 200
        stats_ov = res_ov.json()
        print(
            f"   ✓ Overview: Total = {stats_ov['total_tickets']}, Status = {stats_ov['status_counts']}"
        )
        res_asp = client.get("/api/v1/stats/aspects", headers=admin_headers)
        assert res_asp.status_code == 200
        print(f"   ✓ Aspect matrix: {len(res_asp.json())} nhóm khía cạnh x cảm xúc")

        # 6. Kiểm tra Validation Input (422)
        print("\n[6] Kiểm tra phòng thủ Input rỗng / spam / DoS:")
        bad_payloads = [
            ("Khoảng trắng rỗng", {"content": "      "}),
            ("Thẻ HTML rỗng", {"content": "<b></b>"}),
            ("Toàn dấu chấm", {"content": ".........."}),
            ("Chuỗi siêu dài DoS (6000 ký tự)", {"content": "a" * 6000}),
        ]
        for desc, payload in bad_payloads:
            res = client.post("/api/v1/tickets", json=payload, headers=admin_headers)
            assert res.status_code == 422, f"Kỳ vọng 422 cho '{desc}', nhận {res.status_code}"
            print(f"   ✓ Chặn '{desc}' -> HTTP 422")

        # 7. Kiểm tra câu ngắn tiếng Anh & câu tiếng Việt gắn cờ duyệt
        print("\n[7] Kiểm tra nhận diện ngôn ngữ EN ngắn & VI ngoại ngữ:")
        for text in ("Item arrived broken", "Order missing", "Need help"):
            res = client.post("/api/v1/tickets", json={"content": text}, headers=admin_headers)
            assert res.status_code == 201
            data = res.json()
            assert data["language_flag"] == "en" and data["needs_manual_review"] is False
        res_vi = client.post(
            "/api/v1/tickets",
            json={"content": "Tôi muốn trả lại đơn hàng này vì bị hỏng."},
            headers=admin_headers,
        )
        assert res_vi.status_code == 201
        data_vi = res_vi.json()
        assert data_vi["language_flag"] != "en" and data_vi["needs_manual_review"] is True
        assert data_vi["priority_score"] == 50.0
        print("   ✓ Câu ngắn EN chuẩn xác & câu VI gắn cờ manual review (50.0)")

        # 8. Kiểm tra Logic Phủ định & Word Boundary & UTC 'Z'
        print("\n[8] Kiểm tra Phủ định, Word Boundary & chuẩn UTC 'Z':")
        res_refund = client.post(
            "/api/v1/tickets",
            json={"content": "I did not receive my refund for order #1234."},
            headers=admin_headers,
        )
        assert res_refund.status_code == 201
        assert res_refund.json()["priority_breakdown"]["urgency_bonus"] > 0.0

        res_nu = client.post(
            "/api/v1/tickets",
            json={"content": "This question is not urgent, reply when you are free."},
            headers=admin_headers,
        )
        assert res_nu.status_code == 201
        assert res_nu.json()["priority_breakdown"]["urgency_bonus"] == 0.0

        res_iss = client.post(
            "/api/v1/tickets",
            json={"content": "I have an issue with accessing my profile settings."},
            headers=admin_headers,
        )
        assert res_iss.status_code == 201
        data_iss = res_iss.json()
        assert data_iss["sentiment_label"] != "negative"
        assert data_iss["created_at"].endswith("Z")
        print("   ✓ Phủ định, Word Boundary và chuẩn ISO UTC 'Z' đều đạt")

        # 9. Kiểm tra Vòng đời FSM 4 trạng thái & Đồng bộ Queue
        print("\n[9] Kiểm tra FSM 4 trạng thái & Đồng bộ Hàng đợi:")
        test_ticket_id = data_iss["id"]
        q_size_before = client.get("/api/v1/health").json()["queue_size"]

        assert (
            client.patch(
                f"/api/v1/tickets/{test_ticket_id}/status",
                json={"status": "resolved"},
                headers=admin_headers,
            ).status_code
            == 400
        )
        for next_payload in (
            {"status": "assigned", "assigned_to": "agent_alpha"},
            {"status": "in_progress"},
            {"status": "resolved"},
        ):
            r = client.patch(
                f"/api/v1/tickets/{test_ticket_id}/status",
                json=next_payload,
                headers=admin_headers,
            )
            assert r.status_code == 200
            assert r.json()["status"] == next_payload["status"]

        q_size_after = client.get("/api/v1/health").json()["queue_size"]
        assert q_size_after == q_size_before - 1

        assert (
            client.patch(
                f"/api/v1/tickets/{test_ticket_id}/status",
                json={"status": "in_progress"},
                headers=admin_headers,
            ).status_code
            == 400
        )
        reopen = client.patch(
            f"/api/v1/tickets/{test_ticket_id}/status",
            json={"status": "new"},
            headers=admin_headers,
        )
        assert reopen.status_code == 200 and reopen.json()["status"] == "new"
        assert client.get("/api/v1/health").json()["queue_size"] == q_size_before
        print(f"   ✓ FSM & đồng bộ queue_size ({q_size_before} -> {q_size_after} -> {q_size_before}) đạt chuẩn")

        print("\n" + "=" * 70)
        print("HOÀN THÀNH 100% KIỂM THỬ TOÀN TRÌNH E2E!")
        print("=" * 70)


if __name__ == "__main__":
    run_rigorous_tests()
