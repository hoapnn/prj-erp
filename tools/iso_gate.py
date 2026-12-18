#!/usr/bin/env python3
# file: tools/iso_gate.py
"""iso_gate.py - cổng kiểm tuân thủ của skill iso-compliance.

Chỉ dùng thư viện chuẩn Python (>= 3.9). Không xóa, không ghi đè file đã có.

Lệnh:
  init     dựng docs/compliance/ và evidence/ (bỏ qua file đã tồn tại)
  collect  đọc output tool (Trivy, SARIF, ZAP, Cobertura, Locust, CycloneDX) -> metrics.json
  check    kiểm core | sw | infra | iot | all  (thêm --release ở bước bàn giao)
  cfp      cộng kích thước COSMIC từ cosmic.csv
  price    tính giá khi pricing.json đã có số liệu thật

Mã thoát: 0 đạt, 1 có FAIL, 2 lỗi cấu hình/đầu vào.
"""
from __future__ import annotations

import argparse
import csv
import datetime as _dt
import hashlib
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")  # console Windows
except Exception:
    pass

COMP = Path("docs/compliance")
EVID = Path("evidence")

# ---------------------------------------------------------------- dữ liệu
# Bảng tiêu chí chất lượng 24 dòng (đặc tính: ISO/IEC 25010:2023; chỉ số, ngưỡng: Đề xuất).
# Cột san: "cờ:mức" cách nhau bằng ";" -> mức Sàn = mức lớn nhất trong các cờ đúng.
QUALITY = [
    (1, "Phù hợp chức năng", "% yêu cầu có test case đạt",
     "req_main_pass_pct>=100", "req_all_pass_pct>=100",
     "req_all_pass_pct>=100 & edge_tests==true", "always:1", "always"),
    (2, "Phù hợp chức năng", "Lỗi Critical/High còn mở khi bàn giao",
     "open_crit_high_bugs<=0", "open_crit_high_bugs<=0", "open_crit_high_bugs<=0",
     "always:1", "always"),
    (3, "Hiệu năng", "p95 thời gian phản hồi ở tải hợp đồng (ms)",
     "p95_ms<=3000", "p95_ms<=1500", "p95_ms<=500", "", "always"),
    (4, "Hiệu năng", "Người dùng đồng thời chịu được / số khai trong hợp đồng",
     "concurrency_ratio>=1", "concurrency_ratio>=2", "concurrency_ratio>=5", "", "always"),
    (5, "Tương thích", "Tài liệu API (OpenAPI) và versioning",
     "openapi_doc==true", "openapi_doc==true & api_versioning==true",
     "openapi_doc==true & api_versioning==true & contract_tests==true", "", "always"),
    (6, "Tương thích", "Nền tảng hỗ trợ (trình duyệt, hệ điều hành)",
     "platforms_supported>=1", "platforms_supported>=2", "platform_matrix_met==true", "", "always"),
    (7, "Khả năng tương tác", "Mức WCAG / ISO/IEC 40500 (0 không, 1 A, 2 AA)",
     "always", "wcag_level>=1", "wcag_level>=2", "", "always"),
    (8, "Khả năng tương tác", "% hoàn thành tác vụ khi test người dùng",
     "always", "usability_task_pct>=80", "usability_task_pct>=95", "", "always"),
    (9, "Tin cậy", "Availability mỗi tháng (%)",
     "availability_pct>=99.0", "availability_pct>=99.5", "availability_pct>=99.9",
     "life_critical_alert:2", "always"),
    (10, "Tin cậy", "RTO / RPO (giờ)",
     "rto_h<=24 & rpo_h<=24", "rto_h<=4 & rpo_h<=1", "rto_h<=1 & rpo_h<=0.25",
     "always:1;life_critical_alert:2", "always"),
    (11, "Tin cậy", "Chu kỳ test restore backup (ngày)",
     "restore_test_interval_days<=92", "restore_test_interval_days<=31",
     "restore_test_interval_days<=7", "always:1", "always"),
    (12, "Bảo mật", "Mức OWASP ASVS 5.0 đã kiểm",
     "asvs_level>=1", "asvs_level>=2", "asvs_level>=3", "always:1", "always"),
    (13, "Bảo mật", "Lỗ hổng High/Critical khi bàn giao (SAST, DAST, dependency, secret)",
     "sast_high<=0 & dast_high<=0 & dep_crit_high<=0 & secrets<=0",
     "sast_high<=0 & dast_high<=0 & dep_crit_high<=0 & secrets<=0",
     "sast_high<=0 & dast_high<=0 & dep_crit_high<=0 & secrets<=0", "always:1", "always"),
    (14, "Bảo mật", "Pentest (1 tự quét, 2 pentest nội bộ, 3 pentest độc lập)",
     "pentest_level>=1", "pentest_level>=2", "pentest_level>=3", "", "always"),
    (15, "Bảo mật", "Mã hóa dữ liệu",
     "tls_in_transit==true", "tls_in_transit==true & encrypt_at_rest_sensitive==true",
     "tls_in_transit==true & encrypt_at_rest_sensitive==true & key_mgmt_separated==true",
     "is_health:2", "always"),
    (16, "Bảo mật", "Consent lưu và kiểm chứng được thời điểm, nội dung",
     "consent_verifiable==true", "consent_verifiable==true", "consent_verifiable==true",
     "has_personal_data:1", "has_personal_data"),
    (17, "Bảo mật", "Tách dữ liệu giữa khách (1 logic+test, 2 schema riêng, 3 DB riêng)",
     "tenant_isolation_level>=1", "tenant_isolation_level>=2", "tenant_isolation_level>=3",
     "is_saas:1", "is_saas"),
    (18, "Bảo trì", "Unit test coverage (%)",
     "coverage_pct>=40", "coverage_pct>=60", "coverage_pct>=80", "", "always"),
    (19, "Bảo trì", "Phân tích tĩnh (C3 tạm thay 'Xếp hạng A' - cần chốt)",
     "static_blocker<=0", "static_blocker<=0 & static_critical<=0",
     "static_blocker<=0 & static_critical<=0 & static_major<=0", "always:1", "always"),
    (20, "Bảo trì", "Tài liệu kỹ thuật",
     "doc_readme_install==true", "doc_readme_install==true & doc_architecture_adr==true",
     "doc_readme_install==true & doc_architecture_adr==true & doc_runbook==true", "", "always"),
    (21, "Linh hoạt", "Cách triển khai",
     "deploy_manual_guide==true", "deploy_scripted==true",
     "deploy_iac==true & horizontal_scale==true", "", "always"),
    (22, "Linh hoạt", "Số kiểu hạ tầng hỗ trợ (on-prem, cloud, hybrid)",
     "infra_types_supported>=1", "infra_types_supported>=2", "infra_types_supported>=3", "", "always"),
    (23, "An toàn", "Phân tích mối nguy ISO 14971 + biện pháp kiểm soát đã kiểm chứng",
     "hazard_analysis_verified==true", "hazard_analysis_verified==true",
     "hazard_analysis_verified==true", "is_health_ab:1", "is_health_ab"),
    (24, "Phù hợp chức năng", "Mô tả sản phẩm và tài liệu người dùng theo ISO/IEC 25051",
     "rusp_docs==true", "rusp_docs==true", "rusp_docs==true", "is_packaged:1", "is_packaged"),
]
QUALITY_HEADER = ["dong", "dac_tinh", "tieu_chi", "C1", "C2", "C3", "san", "ap_dung_khi",
                  "de_xuat", "chon", "ghi_chu"]

# 93 control ISO/IEC 27002:2022. Nhãn là tóm tắt tự viết, KHÔNG phải tên chính thức.
SOA = [
    ("5", "Tổ chức", [
        "Chính sách ATTT", "Vai trò, trách nhiệm ATTT", "Tách biệt nhiệm vụ",
        "Trách nhiệm của lãnh đạo", "Liên hệ cơ quan chức năng", "Liên hệ nhóm chuyên môn",
        "Tình báo mối đe dọa", "ATTT trong quản lý dự án", "Kiểm kê tài sản thông tin",
        "Sử dụng tài sản đúng mục đích", "Thu hồi tài sản", "Phân loại thông tin",
        "Gắn nhãn thông tin", "Truyền tải thông tin", "Kiểm soát truy cập", "Quản lý định danh",
        "Thông tin xác thực", "Quyền truy cập", "ATTT với nhà cung cấp",
        "Điều khoản ATTT trong hợp đồng nhà cung cấp", "ATTT chuỗi cung ứng ICT",
        "Giám sát, rà soát dịch vụ nhà cung cấp", "ATTT khi dùng dịch vụ cloud",
        "Chuẩn bị quản lý sự cố", "Đánh giá, phân loại sự kiện ATTT", "Ứng phó sự cố",
        "Rút kinh nghiệm sau sự cố", "Thu thập chứng cứ", "ATTT khi gián đoạn",
        "Sẵn sàng ICT cho liên tục kinh doanh", "Yêu cầu pháp lý, hợp đồng",
        "Quyền sở hữu trí tuệ", "Bảo vệ hồ sơ", "Quyền riêng tư, bảo vệ dữ liệu cá nhân",
        "Rà soát độc lập ATTT", "Tuân thủ chính sách, quy định ATTT",
        "Quy trình vận hành bằng văn bản"]),
    ("6", "Con người", [
        "Thẩm tra nhân sự", "Điều khoản tuyển dụng", "Nhận thức, đào tạo ATTT",
        "Xử lý kỷ luật", "Trách nhiệm sau nghỉ việc, chuyển vị trí", "Thỏa thuận bảo mật (NDA)",
        "Làm việc từ xa", "Báo cáo sự kiện ATTT"]),
    ("7", "Vật lý", [
        "Vành đai an ninh vật lý", "Kiểm soát ra vào", "Bảo vệ văn phòng, phòng, cơ sở",
        "Giám sát an ninh vật lý", "Bảo vệ trước mối đe dọa môi trường",
        "Làm việc trong khu vực bảo mật", "Bàn sạch, màn hình sạch", "Bố trí, bảo vệ thiết bị",
        "An ninh tài sản ngoài trụ sở", "Phương tiện lưu trữ", "Hạ tầng hỗ trợ (điện, làm mát)",
        "An ninh cáp", "Bảo trì thiết bị", "Hủy hoặc tái sử dụng thiết bị an toàn"]),
    ("8", "Công nghệ", [
        "Thiết bị đầu cuối người dùng", "Quyền truy cập đặc quyền", "Hạn chế truy cập thông tin",
        "Truy cập mã nguồn", "Xác thực an toàn", "Quản lý năng lực", "Chống mã độc",
        "Quản lý lỗ hổng kỹ thuật", "Quản lý cấu hình", "Xóa thông tin", "Che dữ liệu",
        "Chống rò rỉ dữ liệu", "Sao lưu", "Dự phòng thiết bị xử lý", "Ghi log",
        "Giám sát hoạt động", "Đồng bộ thời gian", "Dùng tiện ích đặc quyền",
        "Cài phần mềm trên hệ thống vận hành", "An ninh mạng", "An ninh dịch vụ mạng",
        "Phân vùng mạng", "Lọc web", "Dùng mật mã", "Vòng đời phát triển an toàn",
        "Yêu cầu bảo mật ứng dụng", "Nguyên tắc kiến trúc an toàn", "Lập trình an toàn",
        "Kiểm thử bảo mật khi phát triển và nghiệm thu", "Phát triển thuê ngoài",
        "Tách môi trường dev, test, production", "Quản lý thay đổi", "Dữ liệu test",
        "Bảo vệ hệ thống khi kiểm toán"]),
]
SOA_HEADER = ["control", "nhom", "nhan_tom_tat", "ap_dung", "ly_do", "trang_thai",
              "muc_truong_thanh", "bang_chung", "phu_trach", "ra_soat_lan_cuoi", "map_khac"]

# Checklist IoT: yêu cầu viết lại bằng lời riêng, cột nguon chỉ số mục để đối chiếu.
IOT = [
    ("IOT-01", "Không mật khẩu mặc định dùng chung; mỗi thiết bị mật khẩu riêng hoặc bắt đặt lần đầu",
     "EN 303 645 5.1; ISO/IEC 27402 5.2", "always"),
    ("IOT-02", "Có kênh công khai nhận báo lỗ hổng và cam kết thời gian phản hồi",
     "EN 303 645 5.2; NIST IR 8259B", "always"),
    ("IOT-03", "Cập nhật phần mềm có cơ chế an toàn, có ký số, kiểm chữ ký trước khi cài",
     "EN 303 645 5.3; NIST IR 8259A", "always"),
    ("IOT-04", "Công bố thời hạn hỗ trợ bảo mật của thiết bị",
     "EN 303 645 5.3; NIST IR 8259r1", "always"),
    ("IOT-05", "Cập nhật lỗi thì tự quay về bản trước (rollback)", "Đề xuất", "always"),
    ("IOT-06", "Lưu khóa và tham số bảo mật an toàn, không hardcode khóa dùng chung",
     "EN 303 645 5.4", "always"),
    ("IOT-07", "Mã hóa kết nối bằng giao thức đã được kiểm chứng", "EN 303 645 5.5", "always"),
    ("IOT-08", "Tắt cổng, dịch vụ, cổng debug (UART/JTAG) không dùng trong bản phát hành",
     "EN 303 645 5.6", "always"),
    ("IOT-09", "Kiểm toàn vẹn phần mềm khi khởi động (secure boot)", "EN 303 645 5.7", "always"),
    ("IOT-10", "Bảo vệ dữ liệu cá nhân trên thiết bị và khi truyền",
     "EN 303 645 5.8, mục 6; ISO/IEC 27402", "always"),
    ("IOT-11", "Chạy được khi mất mạng hoặc mất điện, tự phục hồi", "EN 303 645 5.9", "always"),
    ("IOT-12", "Thu telemetry, log để phát hiện bất thường",
     "EN 303 645 5.10; NIST IR 8259A", "always"),
    ("IOT-13", "Người dùng xóa được dữ liệu, reset an toàn khi chuyển nhượng hoặc thanh lý",
     "EN 303 645 5.11", "always"),
    ("IOT-14", "Cài đặt, bảo trì dễ, có hướng dẫn cấu hình an toàn", "EN 303 645 5.12", "always"),
    ("IOT-15", "Kiểm tra dữ liệu đầu vào (UI, API, mạng)", "EN 303 645 5.13", "always"),
    ("IOT-16", "Mỗi thiết bị có định danh duy nhất", "NIST IR 8259A", "always"),
    ("IOT-17", "Chỉ người có quyền mới đổi được cấu hình an ninh", "NIST IR 8259A", "always"),
    ("IOT-18", "Có SBOM cho từng bản firmware", "Đề xuất; EU CRA khi bán vào EU", "always"),
    ("IOT-19", "Quét firmware không còn lỗ hổng High/Critical", "Đề xuất", "always"),
    ("IOT-20", "Có mô tả kiến trúc theo các view của ISO/IEC 30141 và threat model",
     "ISO/IEC 30141:2024; ISO/IEC 27400:2022", "always"),
    ("IOT-21", "Có tài liệu bảo mật cho người dùng (cấu hình an toàn, thông báo hết hỗ trợ)",
     "ISO/IEC 27402 5.1; NIST IR 8259B", "always"),
    ("IOT-22", "Mạng IoT tách vùng khỏi mạng văn phòng khi triển khai", "ISO/IEC 27002 8.22", "always"),
    ("IOT-23", "Camera IP bán tại VN đáp ứng QCVN 11:2026/BCA", "Luật VN", "is_ip_camera"),
    ("IOT-24", "Đánh giá theo IEC 62443-4-2 với mức SL mục tiêu", "IEC 62443", "is_industrial"),
    ("IOT-25", "Có quy trình báo cáo lỗ hổng bị khai thác, sự cố nghiêm trọng theo CRA",
     "EU CRA (Quy định 2024/2847)", "market_eu"),
    ("IOT-26", "Có kết quả thử an toàn điện, EMC, hợp quy vô tuyến theo QCVN/IEC của sản phẩm",
     "Ngoài ISO", "always"),
]
IOT_HEADER = ["ma", "yeu_cau", "nguon", "ap_dung_khi", "trang_thai", "bang_chung", "ly_do_hoac_bien_ban"]

ISMS_DOCS = {
    "scope.md": "Phạm vi ISMS", "policy.md": "Chính sách ATTT",
    "risk-method.md": "Phương pháp đánh giá rủi ro", "risk-register.csv": "Kết quả đánh giá rủi ro",
    "risk-treatment.md": "Kế hoạch xử lý rủi ro", "objectives.md": "Mục tiêu ATTT",
    "competence.md": "Bằng chứng năng lực", "monitoring.md": "Kết quả giám sát, đo lường",
    "internal-audit.md": "Chương trình và kết quả audit nội bộ",
    "management-review.md": "Kết quả xem xét lãnh đạo",
    "nonconformities.md": "Điểm không phù hợp và hành động khắc phục",
}
SERVICE_DOCS = {
    "catalogue.md": "Danh mục dịch vụ", "sla.md": "SLA", "capacity.md": "Quản lý năng lực",
    "availability.md": "Quản lý tính sẵn sàng", "continuity.md": "Liên tục dịch vụ",
    "incident.md": "Quản lý sự cố", "service-request.md": "Yêu cầu dịch vụ",
    "problem.md": "Quản lý vấn đề", "change.md": "Quản lý thay đổi",
    "release-deployment.md": "Phát hành, triển khai", "configuration.md": "Quản lý cấu hình",
    "supplier.md": "Quản lý nhà cung cấp",
}
FORBIDDEN = [r"đạt\s+chuẩn\s+iso", r"chứng\s+nhận\s+iso", r"iso[\s-]+certified",
             r"certified\s+iso", r"đạt\s+iso\b", r"tự\s+chứng\s+nhận"]

PROJECT_TEMPLATE = {
    "project": "", "version": "",
    "components": [], "_components": "chọn trong: software, infra, iot",
    "business_model": "", "_business_model": "outsourcing | packaged | saas",
    "infra_types": [], "_infra_types": "onprem, cloud, hybrid",
    "operates_service": None, "_operates_service": "true nếu công ty vận hành hệ thống sau bàn giao",
    "has_personal_data": None, "markets": [], "_markets": "mã nước, ví dụ VN, EU, JP",
    "sme_dpia_exempt": None, "_sme_dpia_exempt": "chỉ true khi công ty xác nhận thuộc diện được tùy chọn DPIA",
    "is_health": None, "health_branch": None, "_health_branch": "A | B | C, theo kết quả sàng lọc",
    "life_critical_alert": False,
    "iot_category": None, "_iot_category": "consumer | ip_camera | industrial",
    "iot_support_period_months": None,
    "declared_concurrency": None, "_declared_concurrency": "số người dùng đồng thời ghi trong hợp đồng",
    "vn_security_level": None, "_vn_security_level": "cấp độ HTTT 1-5 theo NĐ 331/2026, TCVN 14423:2026",
    "maturity_target": 3,
    "isms_path": None, "_isms_path": "đường dẫn tới hồ sơ ISMS cấp công ty",
    "scan_paths": ["README.md", "docs", "site", "public"],
}

# ---------------------------------------------------------------- tiện ích
class Report:
    def __init__(self) -> None:
        self.items: list[dict] = []
        self.evidence: set[str] = set()

    def add(self, status: str, check: str, detail: str = "") -> None:
        self.items.append({"status": status, "check": check, "detail": detail})
        tag = {"PASS": "PASS", "FAIL": "FAIL", "WARN": "WARN", "INFO": "INFO"}[status]
        print(f"[{tag}] {check}" + (f" - {detail}" if detail else ""))

    def ok(self, c, d=""): self.add("PASS", c, d)
    def fail(self, c, d=""): self.add("FAIL", c, d)
    def warn(self, c, d=""): self.add("WARN", c, d)

    @property
    def failed(self) -> bool:
        return any(i["status"] == "FAIL" for i in self.items)


class ConfigError(Exception):
    pass


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def read_csv(p: Path) -> list[dict]:
    with p.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write_new(p: Path, text: str) -> None:
    if p.exists():
        print(f"bỏ qua (đã có): {p}")
        return
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")
    print(f"tạo: {p}")


def write_csv_new(p: Path, header: list[str], rows: list[list]) -> None:
    if p.exists():
        print(f"bỏ qua (đã có): {p}")
        return
    p.parent.mkdir(parents=True, exist_ok=True)
    with p.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)
    print(f"tạo: {p}")


def load_json(p: Path, default=None):
    if not p.exists():
        if default is not None:
            return default
        raise ConfigError(f"thiếu file {p}")
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ConfigError(f"{p} không phải JSON hợp lệ: {e}")


def git_commit() -> str:
    try:
        r = subprocess.run(["git", "rev-parse", "--verify", "HEAD"], capture_output=True,
                           text=True, timeout=10)
        return r.stdout.strip() if r.returncode == 0 and r.stdout.strip() else "unknown"
    except Exception:
        return "unknown"


# ---------------------------------------------------------------- cờ dự án
def load_project() -> tuple[dict, dict]:
    pj = load_json(COMP / "project.json")
    req = ["project", "version", "components", "business_model", "has_personal_data", "is_health"]
    missing = [k for k in req if pj.get(k) in (None, "", [])]
    if missing:
        raise ConfigError("project.json thiếu: " + ", ".join(missing)
                          + " (hỏi lại người dùng, không tự điền)")
    comps = set(pj["components"])
    if not comps <= {"software", "infra", "iot"}:
        raise ConfigError("components chỉ nhận software, infra, iot")
    if pj["business_model"] not in ("outsourcing", "packaged", "saas"):
        raise ConfigError("business_model phải là outsourcing | packaged | saas")
    infra = set(pj.get("infra_types") or [])
    markets = {m.upper() for m in pj.get("markets") or []}
    branch = (pj.get("health_branch") or "").upper()
    f = {
        "always": True,
        "is_outsourcing": pj["business_model"] == "outsourcing",
        "is_packaged": pj["business_model"] == "packaged",
        "is_saas": pj["business_model"] == "saas",
        "has_onprem": "onprem" in infra,
        "has_cloud": bool(infra & {"cloud", "hybrid"}),
        "is_hybrid": "hybrid" in infra,
        "has_personal_data": bool(pj["has_personal_data"]),
        "market_eu": "EU" in markets,
        "market_foreign": bool(markets - {"VN"}),
        "is_health": bool(pj["is_health"]),
        "is_health_ab": bool(pj["is_health"]) and branch in ("A", "B"),
        "is_medical_device": bool(pj["is_health"]) and branch == "A",
        "life_critical_alert": bool(pj.get("life_critical_alert")),
        "is_ip_camera": pj.get("iot_category") == "ip_camera",
        "is_industrial": pj.get("iot_category") == "industrial",
        "is_consumer_iot": pj.get("iot_category") == "consumer",
        "operates_service": bool(pj.get("operates_service")) or pj["business_model"] == "saas",
    }
    return pj, f


def flag_true(expr: str, flags: dict) -> bool:
    expr = (expr or "always").strip()
    for part in expr.split("|"):
        part = part.strip()
        neg = part.startswith("!")
        name = part[1:] if neg else part
        if name not in flags:
            raise ConfigError(f"cờ không hợp lệ: {name}")
        if flags[name] != neg:
            return True
    return False


def floor_level(spec: str, flags: dict) -> int:
    lv = 0
    for part in (spec or "").split(";"):
        if part.strip():
            name, val = part.split(":")
            if flag_true(name, flags):
                lv = max(lv, int(val))
    return lv


# ---------------------------------------------------------------- điều kiện đo
COND = re.compile(r"^([a-z0-9_]+)\s*(>=|<=|==|!=|>|<)\s*(.+)$")


def _val(s: str):
    s = s.strip()
    if s.lower() in ("true", "false"):
        return s.lower() == "true"
    try:
        return float(s)
    except ValueError:
        return s


def eval_condition(expr: str, metrics: dict, rep: Report, label: str) -> bool:
    if expr.strip() == "always":
        rep.ok(label, "mức này không yêu cầu số đo")
        return True
    good = True
    for part in expr.split("&"):
        m = COND.match(part.strip())
        if not m:
            raise ConfigError(f"{label}: điều kiện sai cú pháp '{part}'")
        key, op, want = m.group(1), m.group(2), _val(m.group(3))
        entry = metrics.get(key)
        if entry is None:
            rep.fail(label, f"thiếu số đo '{key}' trong metrics.json")
            good = False
            continue
        val = entry.get("value") if isinstance(entry, dict) else entry
        ev = entry.get("evidence") if isinstance(entry, dict) else None
        if not ev:
            rep.fail(label, f"'{key}' không có file bằng chứng")
            good = False
            continue
        if not Path(ev).exists():
            rep.fail(label, f"'{key}': không thấy file bằng chứng {ev}")
            good = False
            continue
        rep.evidence.add(ev)
        try:
            if isinstance(want, bool):
                val = val if isinstance(val, bool) else str(val).lower() == "true"
            elif isinstance(want, float):
                val = float(val)
            res = {">=": val >= want, "<=": val <= want, "==": val == want,
                   "!=": val != want, ">": val > want, "<": val < want}[op]
        except (TypeError, ValueError):
            rep.fail(label, f"'{key}' có giá trị không so được: {val!r}")
            good = False
            continue
        if res:
            rep.ok(label, f"{key}={val} (cần {op}{m.group(3).strip()})")
        else:
            rep.fail(label, f"{key}={val}, cần {op}{m.group(3).strip()} - nguồn {ev}")
            good = False
    return good


# ---------------------------------------------------------------- init
def cmd_init(_args) -> int:
    write_new(COMP / "project.json", json.dumps(PROJECT_TEMPLATE, ensure_ascii=False, indent=2) + "\n")
    write_csv_new(COMP / "quality-profile.csv", QUALITY_HEADER,
                  [[r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], "", "", ""] for r in QUALITY])
    soa_rows = []
    for grp, name, labels in SOA:
        for i, lab in enumerate(labels, 1):
            soa_rows.append([f"{grp}.{i}", name, lab, "", "", "", "", "", "", "", ""])
    write_csv_new(COMP / "soa.csv", SOA_HEADER, soa_rows)
    write_csv_new(COMP / "iot-checklist.csv", IOT_HEADER,
                  [[a, b, c, d, "", "", ""] for a, b, c, d in IOT])
    write_csv_new(COMP / "cosmic.csv", ["quy_trinh_chuc_nang", "E", "X", "R", "W", "ghi_chu"], [])
    write_csv_new(COMP / "risk-register.csv",
                  ["ma", "mo_ta", "tai_san", "kha_nang_1_5", "anh_huong_1_5", "muc_rui_ro",
                   "xu_ly", "control_lien_quan", "phu_trach", "han", "trang_thai"], [])
    write_new(COMP / "metrics.json", "{}\n")
    write_new(COMP / "pricing.json", json.dumps(
        {"p_cfp": None, "f_sla": None, "k": {},
         "_ghi_chu": "chỉ điền từ dữ liệu chi phí thật; k là phụ phí % theo dòng, ví dụ {\"3\": {\"2\": 0.05, \"3\": 0.15}}"},
        ensure_ascii=False, indent=2) + "\n")
    for d in ("waivers", "reports", "health", "privacy", "cloud", "services", "bcp", "legal", "iot"):
        write_new(COMP / d / ".keep", "")
    write_new(EVID / ".keep", "")
    print("\nXong. Bước tiếp: điền project.json theo câu trả lời router, không tự suy diễn.")
    return 0


# ---------------------------------------------------------------- collect
def _merge(metrics: dict, key: str, value, ev: Path) -> None:
    metrics[key] = {"value": value, "evidence": ev.as_posix(), "tool": "auto",
                    "at": _dt.datetime.now().isoformat(timespec="seconds")}
    print(f"  {key} = {value}  ({ev})")


def cmd_collect(args) -> int:
    mpath = COMP / "metrics.json"
    metrics = load_json(mpath, default={})
    e = Path(args.evidence)
    found = 0
    p = e / "trivy.json"
    if p.exists():
        d = load_json(p)
        vulns = [v for r in d.get("Results", []) for v in (r.get("Vulnerabilities") or [])]
        secrets = [s for r in d.get("Results", []) for s in (r.get("Secrets") or [])]
        _merge(metrics, "dep_crit_high", sum(v.get("Severity") in ("CRITICAL", "HIGH") for v in vulns), p)
        _merge(metrics, "secrets", len(secrets), p)
        found += 1
    p = e / "sast.sarif"
    if p.exists():
        d = load_json(p)
        high = 0
        for run in d.get("runs", []):
            # SARIF: mức độ ở result.level, không có thì lấy defaultConfiguration.level của rule
            rules = run.get("tool", {}).get("driver", {}).get("rules", []) or []
            by_id = {r.get("id"): r for r in rules}
            for r in run.get("results", []):
                lv = r.get("level")
                if lv is None:
                    rule = by_id.get(r.get("ruleId"))
                    if rule is None and isinstance(r.get("ruleIndex"), int) and r["ruleIndex"] < len(rules):
                        rule = rules[r["ruleIndex"]]
                    lv = ((rule or {}).get("defaultConfiguration") or {}).get("level", "warning")
                high += lv == "error"
        _merge(metrics, "sast_high", high, p)
        found += 1
    p = e / "zap.json"
    if p.exists():
        d = load_json(p)
        alerts = [a for s in d.get("site", []) for a in s.get("alerts", [])]
        _merge(metrics, "dast_high", sum(int(a.get("riskcode", 0)) >= 3 for a in alerts), p)
        found += 1
    p = e / "coverage.xml"
    if p.exists():
        try:
            rate = float(ET.parse(p).getroot().get("line-rate"))
        except (ET.ParseError, TypeError, ValueError) as ex:
            raise ConfigError(f"{p}: không đọc được line-rate Cobertura ({ex})")
        _merge(metrics, "coverage_pct", round(rate * 100, 2), p)
        found += 1
    p = e / "locust_stats.csv"
    if p.exists():
        rows = [r for r in read_csv(p) if r.get("Name") == "Aggregated"]
        if not rows or "95%" not in rows[0]:
            raise ConfigError(f"{p}: không thấy dòng Aggregated / cột 95%")
        _merge(metrics, "p95_ms", float(rows[0]["95%"]), p)
        found += 1
    p = e / "sbom.cdx.json"
    if p.exists():
        d = load_json(p)
        _merge(metrics, "sbom_components", len(d.get("components", [])), p)
        found += 1
    mpath.write_text(json.dumps(metrics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Đã đọc {found} output tool, ghi vào {mpath}")
    return 0


# ---------------------------------------------------------------- check: core
def check_core(pj: dict, flags: dict, rep: Report) -> None:
    rep.ok("CORE project.json", f"{pj['project']} {pj['version']} - {', '.join(pj['components'])}")
    # Câu chữ bị cấm khi nói về ISO
    pat = re.compile("|".join(FORBIDDEN), re.IGNORECASE)
    hits = []
    for base in pj.get("scan_paths") or []:
        b = Path(base)
        files = [b] if b.is_file() else (list(b.rglob("*")) if b.is_dir() else [])
        for f in files:
            if not f.is_file() or f.suffix.lower() not in (".md", ".txt", ".html", ".htm", ".json", ".yml", ".yaml"):
                continue
            if COMP in f.parents or f.parts[:2] == ("docs", "compliance"):
                continue
            try:
                for n, line in enumerate(f.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
                    if pat.search(line):
                        hits.append(f"{f}:{n}")
            except OSError:
                pass
    if hits:
        rep.fail("CORE câu chữ về ISO", "có câu 'đạt/chứng nhận ISO' tại " + ", ".join(hits[:10]))
    else:
        rep.ok("CORE câu chữ về ISO", "không có câu khẳng định 'đạt/chứng nhận ISO'")
    # Sức khỏe
    if flags["is_health"] and not flags["has_personal_data"]:
        rep.warn("CORE dữ liệu sức khỏe", "is_health=true nhưng has_personal_data=false - xác nhận lại với người dùng")
    if flags["is_health"]:
        if (pj.get("health_branch") or "").upper() not in ("A", "B", "C"):
            rep.fail("CORE sàng lọc sức khỏe", "health_branch chưa có A/B/C - chưa được báo giá")
        elif not (COMP / "health" / "screening.md").exists():
            rep.fail("CORE sàng lọc sức khỏe", "thiếu health/screening.md")
        else:
            rep.ok("CORE sàng lọc sức khỏe", f"nhánh {pj['health_branch']}")
            rep.evidence.add((COMP / "health" / "screening.md").as_posix())
        if flags["is_medical_device"]:
            rep.warn("CORE thiết bị y tế", "nhánh A: cần ISO 13485, IEC 62304 và thủ tục đăng ký - ngoài phạm vi gate tự động")
    # Dữ liệu cá nhân
    if flags["has_personal_data"]:
        dpia = COMP / "privacy" / "dpia.md"
        if dpia.exists():
            rep.ok("CORE DPIA")
            rep.evidence.add(dpia.as_posix())
        elif flags["is_health"]:
            rep.fail("CORE DPIA", "có dữ liệu sức khỏe: bắt buộc DPIA dù được miễn [Đề xuất]")
        elif pj.get("sme_dpia_exempt") is True:
            rep.warn("CORE DPIA", "công ty xác nhận thuộc diện tùy chọn DPIA - nên vẫn làm")
        else:
            rep.fail("CORE DPIA", "thiếu privacy/dpia.md")
        for mk in pj.get("markets") or ["VN"]:
            pol = COMP / "privacy" / f"policy-{mk.upper()}.md"
            if pol.exists():
                rep.ok(f"CORE privacy policy {mk.upper()}")
                rep.evidence.add(pol.as_posix())
            else:
                rep.fail(f"CORE privacy policy {mk.upper()}", f"thiếu {pol}")
            if mk.upper() != "VN" and not (COMP / "legal" / f"review-{mk.upper()}.md").exists():
                rep.warn(f"CORE rà soát luật {mk.upper()}", "chưa có ý kiến luật sư địa phương")


# ---------------------------------------------------------------- check: software
def check_sw(pj: dict, flags: dict, rep: Report, release: bool,
             plan: bool = False, only: set | None = None) -> None:
    qp = COMP / "quality-profile.csv"
    if not qp.exists():
        raise ConfigError("thiếu quality-profile.csv (chạy init)")
    metrics = load_json(COMP / "metrics.json", default={})
    rows = read_csv(qp)
    if len(rows) != len(QUALITY):
        rep.fail("SW bảng tiêu chí", f"có {len(rows)} dòng, cần {len(QUALITY)}")
    for r in rows:
        n = r["dong"]
        label = f"SW Q{n} {r['tieu_chi']}"
        if only and n not in only:
            continue
        if not flag_true(r["ap_dung_khi"], flags):
            rep.add("INFO", label, "không áp dụng")
            continue
        try:
            chosen = int(r["chon"])
        except ValueError:
            rep.fail(label, "chưa chọn mức (cột 'chon' = 1, 2 hoặc 3)")
            continue
        if chosen not in (1, 2, 3):
            rep.fail(label, "mức chọn phải là 1, 2 hoặc 3")
            continue
        fl = floor_level(r["san"], flags)
        if chosen < fl:
            rep.fail(label, f"chọn C{chosen} thấp hơn Sàn C{fl} - dòng Sàn không được deal")
            continue
        proposed = r.get("de_xuat", "").strip()
        if proposed.isdigit() and chosen < int(proposed):
            w = COMP / "waivers" / f"Q{n}.md"
            if w.exists():
                rep.ok(label + " biên bản hạ mức", w.as_posix())
                rep.evidence.add(w.as_posix())
            else:
                rep.fail(label, f"hạ từ C{proposed} xuống C{chosen} nhưng thiếu biên bản {w}")
        if n == "4" and not pj.get("declared_concurrency"):
            rep.fail(label, "thiếu declared_concurrency (số user đồng thời trong hợp đồng)")
        if plan:
            rep.ok(label, f"chọn C{chosen}, Sàn C{fl}")
        else:
            eval_condition(r[f"C{chosen}"], metrics, rep, label + f" [C{chosen}]")
    if flags["is_outsourcing"]:
        cos = COMP / "cosmic.csv"
        total = cosmic_total(cos) if cos.exists() else 0
        if total > 0:
            rep.ok("SW kích thước COSMIC", f"{total} CFP")
            rep.evidence.add(cos.as_posix())
        else:
            rep.warn("SW kích thước COSMIC", "chưa đo CFP - báo giá theo cách hiện tại")
    if release:
        ver = pj["version"]
        for f, name in ((f"eval-25040-{ver}.md", "báo cáo đánh giá 25040"),
                        (f"doc-product-{ver}.md", "bản tự công bố sản phẩm 17050")):
            p = COMP / "reports" / f
            if p.exists():
                rep.ok(f"SW {name}", p.as_posix())
                rep.evidence.add(p.as_posix())
            else:
                rep.fail(f"SW {name}", f"thiếu {p}")


# ---------------------------------------------------------------- check: infra
def check_infra(pj: dict, flags: dict, rep: Report) -> None:
    sp = COMP / "soa.csv"
    if not sp.exists():
        raise ConfigError("thiếu soa.csv (chạy init)")
    rows = read_csv(sp)
    expected = [f"{g}.{i}" for g, _, labs in SOA for i in range(1, len(labs) + 1)]
    got = [r["control"] for r in rows]
    if sorted(got) != sorted(expected):
        miss = sorted(set(expected) - set(got))
        extra = sorted(set(got) - set(expected))
        rep.fail("INFRA SoA đủ 93 control", f"thiếu {miss[:8]} thừa {extra[:8]}")
    else:
        rep.ok("INFRA SoA đủ 93 control")
    target = int(pj.get("maturity_target") or 3)
    bad = 0
    for r in rows:
        c = r["control"]
        ap = r["ap_dung"].strip().lower()
        if ap not in ("co", "có", "khong", "không"):
            rep.fail(f"INFRA {c}", "cột ap_dung phải là có/không")
            bad += 1
            continue
        if ap in ("khong", "không"):
            if not r["ly_do"].strip():
                rep.fail(f"INFRA {c}", "loại trừ nhưng thiếu lý do")
                bad += 1
            continue
        try:
            mt = int(r["muc_truong_thanh"])
        except ValueError:
            rep.fail(f"INFRA {c}", "thiếu mức trưởng thành 0-5")
            bad += 1
            continue
        if mt < target:
            rep.fail(f"INFRA {c} {r['nhan_tom_tat']}", f"mức {mt} < mục tiêu {target}")
            bad += 1
        evs = [x.strip() for x in r["bang_chung"].split("|") if x.strip()]
        if not evs:
            rep.fail(f"INFRA {c}", "áp dụng nhưng không có bằng chứng")
            bad += 1
        for ev in evs:
            if Path(ev).exists():
                rep.evidence.add(ev)
            else:
                rep.fail(f"INFRA {c}", f"không thấy bằng chứng {ev}")
                bad += 1
    if bad == 0:
        rep.ok("INFRA SoA từng control", f"mọi control áp dụng >= mức {target}, đủ bằng chứng")
    # Hồ sơ ISMS cấp công ty (27001 điều 4-10)
    ip = pj.get("isms_path")
    if not ip:
        rep.fail("INFRA hồ sơ ISMS", "chưa khai isms_path tới hồ sơ ISMS cấp công ty")
    else:
        miss = [n for f, n in ISMS_DOCS.items() if not (Path(ip) / f).exists()]
        if miss:
            rep.fail("INFRA hồ sơ ISMS", "thiếu: " + "; ".join(miss))
        else:
            rep.ok("INFRA hồ sơ ISMS", f"đủ {len(ISMS_DOCS)} hồ sơ tại {ip}")
    # Quản lý dịch vụ 20000-1
    if flags["operates_service"]:
        miss = [n for f, n in SERVICE_DOCS.items() if not (COMP / "services" / f).exists()]
        if miss:
            rep.fail("INFRA quy trình 20000-1", "thiếu: " + "; ".join(miss))
        else:
            rep.ok("INFRA quy trình 20000-1", f"đủ bộ tối thiểu {len(SERVICE_DOCS)} quy trình")
        rep.warn("INFRA quy trình 20000-1", "bộ tối thiểu [Đề xuất] - đối chiếu đủ danh sách quy trình ở điều 8 bản gốc")
    if flags["has_cloud"]:
        m = COMP / "cloud" / "responsibility-matrix.csv"
        if m.exists() and len(read_csv(m)) > 0:
            rep.ok("INFRA ma trận trách nhiệm cloud (27017)")
            rep.evidence.add(m.as_posix())
        else:
            rep.fail("INFRA ma trận trách nhiệm cloud (27017)", f"thiếu hoặc rỗng {m}")
        if flags["has_personal_data"]:
            rep.warn("INFRA 27018", "xử lý DLCN của khách trên public cloud: rà control 27018:2025")
    if flags["has_onprem"]:
        bcp = COMP / "bcp" / "bcp.md"
        drills = list((COMP / "bcp").glob("drill-*.md"))
        if bcp.exists() and drills:
            rep.ok("INFRA BCP on-prem (22301)", f"{len(drills)} lần diễn tập")
        else:
            rep.fail("INFRA BCP on-prem (22301)", "thiếu bcp/bcp.md hoặc biên bản diễn tập bcp/drill-*.md")
    lv = pj.get("vn_security_level")
    if lv in (1, 2, 3, 4, 5):
        rep.ok("INFRA cấp độ HTTT (Luật ANM 116/2025)", f"cấp {lv}")
        if not (COMP / "legal" / "vn-security-level.md").exists():
            rep.warn("INFRA hồ sơ cấp độ", "chưa có legal/vn-security-level.md")
    else:
        rep.fail("INFRA cấp độ HTTT (Luật ANM 116/2025)", "chưa xác định vn_security_level 1-5")
    metrics = load_json(COMP / "metrics.json", default={})
    if "infra_vuln_crit_high" in metrics:
        eval_condition("infra_vuln_crit_high<=0", metrics, rep, "INFRA quét lỗ hổng hạ tầng")
    else:
        rep.fail("INFRA quét lỗ hổng hạ tầng", "thiếu số đo infra_vuln_crit_high")


# ---------------------------------------------------------------- check: iot
def check_iot(pj: dict, flags: dict, rep: Report) -> None:
    cp = COMP / "iot-checklist.csv"
    if not cp.exists():
        raise ConfigError("thiếu iot-checklist.csv (chạy init)")
    if not pj.get("iot_category"):
        rep.fail("IOT loại thiết bị", "chưa khai iot_category")
    for r in read_csv(cp):
        label = f"IOT {r['ma']} {r['yeu_cau']}"
        if not flag_true(r["ap_dung_khi"], flags):
            rep.add("INFO", label, "không áp dụng")
            continue
        st = r["trang_thai"].strip().lower()
        if st == "dat":
            evs = [x.strip() for x in r["bang_chung"].split("|") if x.strip()]
            missing = [x for x in evs if not Path(x).exists()]
            if not evs or missing:
                rep.fail(label, "đạt nhưng thiếu file bằng chứng " + ", ".join(missing))
            else:
                rep.ok(label)
                rep.evidence.update(evs)
        elif st == "khong_ap_dung":
            if r["ly_do_hoac_bien_ban"].strip():
                rep.warn(label, "không áp dụng: " + r["ly_do_hoac_bien_ban"].strip())
            else:
                rep.fail(label, "không áp dụng nhưng thiếu lý do")
        elif st == "chap_nhan_rui_ro":
            w = Path(r["ly_do_hoac_bien_ban"].strip() or "_")
            if w.exists():
                rep.warn(label, f"chấp nhận rủi ro theo {w}")
                rep.evidence.add(w.as_posix())
            else:
                rep.fail(label, "chấp nhận rủi ro nhưng thiếu file biên bản")
        else:
            rep.fail(label, f"trạng thái '{st or 'trống'}' (dat | khong_ap_dung | chap_nhan_rui_ro)")
    sb = Path(EVID / "sbom.cdx.json")
    if sb.exists() and len(load_json(sb).get("components", [])) > 0:
        rep.ok("IOT SBOM", sb.as_posix())
        rep.evidence.add(sb.as_posix())
    else:
        rep.fail("IOT SBOM", f"thiếu hoặc rỗng {sb}")
    metrics = load_json(COMP / "metrics.json", default={})
    if "fw_crit_high" in metrics:
        eval_condition("fw_crit_high<=0", metrics, rep, "IOT quét firmware")
    else:
        rep.fail("IOT quét firmware", "thiếu số đo fw_crit_high")
    sp = pj.get("iot_support_period_months")
    if isinstance(sp, (int, float)) and sp > 0:
        rep.ok("IOT thời hạn hỗ trợ", f"{sp} tháng")
    else:
        rep.fail("IOT thời hạn hỗ trợ", "chưa công bố iot_support_period_months")


# ---------------------------------------------------------------- check
def cmd_check(args) -> int:
    rep = Report()
    pj, flags = load_project()
    target = args.target
    comps = set(pj["components"])
    print(f"== iso_gate check {target} | {pj['project']} {pj['version']} ==")
    check_core(pj, flags, rep)
    if target in ("sw", "all") and ("software" in comps or target == "sw"):
        only = {x.strip() for x in args.rows.split(",")} if args.rows else None
        check_sw(pj, flags, rep, args.release, args.plan, only)
    if target in ("infra", "all") and ("infra" in comps or target == "infra"):
        check_infra(pj, flags, rep)
    if target in ("iot", "all") and ("iot" in comps or target == "iot"):
        check_iot(pj, flags, rep)
    ts = _dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    log = {
        "tool": "iso_gate", "target": target, "release": args.release,
        "project": pj["project"], "version": pj["version"], "commit": git_commit(),
        "time": _dt.datetime.now().isoformat(timespec="seconds"),
        "result": "FAIL" if rep.failed else "PASS",
        "counts": {s: sum(i["status"] == s for i in rep.items) for s in ("PASS", "FAIL", "WARN", "INFO")},
        "items": rep.items,
        "evidence": [{"path": p, "sha256": sha256(Path(p))} for p in sorted(rep.evidence) if Path(p).is_file()],
    }
    out = EVID / "gate-log" / f"{ts}-{target}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    c = log["counts"]
    print(f"\nKẾT QUẢ: {log['result']}  (PASS {c['PASS']}, FAIL {c['FAIL']}, WARN {c['WARN']})")
    print(f"Log: {out}")
    return 1 if rep.failed else 0


# ---------------------------------------------------------------- cfp, price
def cosmic_total(p: Path) -> int:
    total = 0
    for r in read_csv(p):
        for k in ("E", "X", "R", "W"):
            v = (r.get(k) or "0").strip() or "0"
            if not v.isdigit():
                raise ConfigError(f"cosmic.csv: '{r.get('quy_trinh_chuc_nang')}' cột {k} không phải số")
            total += int(v)
    return total


def cmd_cfp(_args) -> int:
    p = COMP / "cosmic.csv"
    if not p.exists():
        raise ConfigError("thiếu cosmic.csv")
    rows = read_csv(p)
    print(f"{len(rows)} quy trình chức năng, tổng {cosmic_total(p)} CFP (mỗi data movement E/X/R/W = 1 CFP)")
    return 0


def cmd_price(_args) -> int:
    pr = load_json(COMP / "pricing.json")
    if not isinstance(pr.get("p_cfp"), (int, float)) or not isinstance(pr.get("f_sla"), (int, float)):
        print("Chưa có p_cfp / f_sla từ dữ liệu chi phí thật -> không tính. Báo giá theo cách hiện tại.")
        return 2
    s = cosmic_total(COMP / "cosmic.csv")
    _, flags = load_project()
    ksum, missing = 0.0, []
    for r in read_csv(COMP / "quality-profile.csv"):
        if not flag_true(r["ap_dung_khi"], flags) or not r["chon"].strip().isdigit():
            continue
        lv = int(r["chon"])
        if lv == 1:
            continue
        k = (pr.get("k") or {}).get(r["dong"], {}).get(str(lv))
        if k is None:
            missing.append(f"Q{r['dong']}/C{lv}")
        else:
            ksum += float(k)
    if missing:
        print("Thiếu hệ số k thật cho: " + ", ".join(missing) + " -> không tính.")
        return 2
    price = s * pr["p_cfp"] * (1 + ksum) + pr["f_sla"]
    print(f"Giá = {s} CFP x {pr['p_cfp']} x (1 + {ksum:.4f}) + {pr['f_sla']} = {price:,.0f}")
    return 0


# ---------------------------------------------------------------- main
def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="iso_gate", description="Cổng kiểm tuân thủ ISO (skill iso-compliance)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init")
    c = sub.add_parser("collect")
    c.add_argument("--evidence", default=str(EVID))
    k = sub.add_parser("check")
    k.add_argument("target", choices=["core", "sw", "infra", "iot", "all"])
    k.add_argument("--release", action="store_true", help="bước bàn giao: đòi thêm báo cáo 25040 và bản tự công bố")
    k.add_argument("--plan", action="store_true", help="G1: chỉ kiểm mức chọn, Sàn, biên bản; chưa chấm số đo")
    k.add_argument("--rows", default="", help="chỉ chấm các dòng này, ví dụ 13,18,19 (dùng trong CI từng PR)")
    sub.add_parser("cfp")
    sub.add_parser("price")
    a = ap.parse_args(argv)
    try:
        return {"init": cmd_init, "collect": cmd_collect, "check": cmd_check,
                "cfp": cmd_cfp, "price": cmd_price}[a.cmd](a)
    except ConfigError as e:
        print(f"[LỖI CẤU HÌNH] {e}")
        return 2


if __name__ == "__main__":
    sys.exit(main())
