#!/usr/bin/env python3
"""Sinh docs/compliance/DE-XUAT-MUC.md: đề xuất mức C1/C2/C3 cho 24 dòng, kèm kiểm số đo thật. Chạy từ gốc repo."""
import contextlib, csv, io, json, sys
sys.path.insert(0, 'tools')
import iso_gate as g

rows = list(csv.DictReader(open('docs/compliance/quality-profile.csv', encoding='utf-8-sig')))
met = json.load(open('docs/compliance/metrics.json'))
pj, flags = g.load_project()
out = ["# Đề xuất mức C1/C2/C3 cho 24 dòng (để duyệt nhanh)", "",
       "> Sinh bởi `tools/propose_levels.py` từ `quality-profile.csv`, `metrics.json` và `evidence/`. **Đề xuất, chưa phải quyết định.** Người chọn mức ghi vào cột `chon` của `quality-profile.csv`; hạ dưới đề xuất ở dòng không phải Sàn thì cần `waivers/Q<n>.md`; dòng Sàn không được hạ. Cột \"Hiện đạt?\" kiểm số đo thật với điều kiện của mức đề xuất.", "",
       "| # | Tiêu chí | Sàn | Đề xuất | Hiện đạt? | Còn thiếu số đo | Lý do và hiện trạng |", "|---|---|---|---|---|---|---|"]
for r in rows:
    n = r['dong']
    if not g.flag_true(r['ap_dung_khi'], flags):
        out.append(f"| {n} | {r['tieu_chi']} | — | không áp dụng | — | — | {r['ghi_chu'] or 'không áp dụng cho SaaS'} |")
        continue
    lv = int(r['de_xuat']); rep = g.Report()
    with contextlib.redirect_stdout(io.StringIO()):
        ok = g.eval_condition(r[f'C{lv}'], met, rep, 'x')
    miss = sorted({i['detail'].split("'")[1] for i in rep.items if i['status'] == 'FAIL' and "thiếu số đo '" in i['detail']})
    bad = [i['detail'] for i in rep.items if i['status'] == 'FAIL' and "thiếu số đo" not in i['detail']]
    fl = g.floor_level(r['san'], flags)
    status = 'Có' if ok else ('Không' if bad else 'Chưa đo')
    why = (r['ghi_chu'] or '').replace('[Đề xuất 18/12/2026, chờ duyệt] ', '')
    out.append(f"| {n} | {r['tieu_chi']} | {('C' + str(fl)) if fl else 'deal'} | C{lv} | {status} | {', '.join('`' + k + '`' for k in miss) or ('; '.join(bad) or '—')} | {why} |")
open('docs/compliance/DE-XUAT-MUC.md', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print(f"{sum(1 for l in out if '| Có |' in l)} dòng đạt mức đề xuất, {sum(1 for l in out if '| Chưa đo |' in l)} chưa đo")
