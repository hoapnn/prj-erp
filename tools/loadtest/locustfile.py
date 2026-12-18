"""Kiểm tải API ERP: mỗi người dùng ảo đăng nhập rồi đọc dữ liệu như người dùng thật (chỉ GET).
Chạy: ERP_LT_PASSWORD=... locust -f tools/loadtest/locustfile.py --headless -u 20 -r 5 -t 60s --host http://127.0.0.1:3999 --csv evidence/locust
Không chạy vào máy chủ demo đang phục vụ người dùng."""
import os
from locust import HttpUser, between, task

TENANT = os.environ.get("ERP_LT_TENANT", "anphu")
LOGIN = os.environ.get("ERP_LT_LOGIN", "u-owner")
PASSWORD = os.environ["ERP_LT_PASSWORD"]


class ErpUser(HttpUser):
    wait_time = between(0.5, 2)

    def on_start(self):
        r = self.client.post("/api/v1/auth/login", json={"tenant": TENANT, "login": LOGIN, "password": PASSWORD}, name="login")
        self.h = {"authorization": "Bearer " + r.json()["token"]}

    def get(self, path, name=None):
        self.client.get("/api/v1/" + path, headers=self.h, name=name or path.split("?")[0])

    @task(5)
    def orders(self): self.get("sales/orders?limit=20", "sales/orders")
    @task(3)
    def invoices(self): self.get("finance/invoices")
    @task(3)
    def partners(self): self.get("partners")
    @task(2)
    def stock(self): self.get("stock/balances")
    @task(2)
    def receivables(self): self.get("finance/receivables")
    @task(1)
    def trial_balance(self): self.get("finance/trial-balance?from=2026-01-01&to=2026-12-31", "finance/trial-balance")
    @task(1)
    def me(self): self.get("auth/me")
