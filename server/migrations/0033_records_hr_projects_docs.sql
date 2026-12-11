-- 0033: Nhân sự, Dự án, Tài liệu cho mobile, trên khung bản ghi của 0032 (create_record_table).

/** Nâng bộ đếm lên ít nhất p_min (nhập lại bản ghi có số sẵn, ví dụ dữ liệu từ trình duyệt): số cấp sau không trùng */
CREATE FUNCTION bump_sequence(p_tenant uuid, p_key text, p_year int, p_min int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO doc_sequence (tenant_id, key, branch_id, year, next_value) VALUES (p_tenant, p_key, NULL, p_year, p_min)
  ON CONFLICT (tenant_id, key, branch_id, year) DO UPDATE SET next_value = GREATEST(doc_sequence.next_value, EXCLUDED.next_value);
END $$;
REVOKE ALL ON FUNCTION bump_sequence(uuid, text, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bump_sequence(uuid, text, int, int) TO erp_app;

-- ───────── Nhân sự ─────────
SELECT create_record_table('hr_profile',  -- id = mã nhân viên (người dùng)
  $c$salary numeric(18, 2) NOT NULL DEFAULT 0 CHECK (salary >= 0), allowance numeric(18, 2) NOT NULL DEFAULT 0 CHECK (allowance >= 0),
     contract text NOT NULL DEFAULT 'indefinite' CHECK (contract IN ('indefinite', 'fixed', 'probation', 'intern', 'contractor')), contract_end date$c$,
  'salary, allowance, contract, contract_end');
SELECT create_record_table('hr_leave',
  $c$employee text NOT NULL, type text NOT NULL CHECK (type IN ('annual', 'sick', 'unpaid', 'wedding', 'bereavement', 'maternity')),
     from_date date NOT NULL, to_date date NOT NULL, days numeric(5, 1) NOT NULL CHECK (days > 0), half boolean NOT NULL DEFAULT false,
     status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')), decided_by text,
     CHECK (to_date >= from_date)$c$,
  'type, from_date, to_date, days, half, status, decided_by');
SELECT create_record_table('hr_attendance',
  $c$employee text NOT NULL, day date NOT NULL, check_in text CHECK (check_in ~ '^\d{2}:\d{2}$'), check_out text CHECK (check_out ~ '^\d{2}:\d{2}$')$c$,
  'check_in, check_out');
CREATE UNIQUE INDEX hr_attendance_day ON hr_attendance (tenant_id, employee, day) WHERE archived_at IS NULL;
SELECT create_record_table('hr_payroll_run',
  $c$month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
     status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'paid')),
     headcount int NOT NULL DEFAULT 0, gross numeric(18, 2) NOT NULL DEFAULT 0, net numeric(18, 2) NOT NULL DEFAULT 0, cost numeric(18, 2) NOT NULL DEFAULT 0$c$,
  'status, headcount, gross, net, cost');
CREATE UNIQUE INDEX hr_payroll_run_month ON hr_payroll_run (tenant_id, month) WHERE archived_at IS NULL;
SELECT create_record_table('hr_setting', $c$kind text NOT NULL DEFAULT 'rules'$c$, 'kind');
CREATE INDEX hr_leave_employee ON hr_leave (tenant_id, employee, from_date) WHERE archived_at IS NULL;
INSERT INTO record_transition (tbl, from_status, to_status) VALUES
  ('hr_leave', 'pending', 'approved'), ('hr_leave', 'pending', 'rejected'), ('hr_leave', 'pending', 'cancelled'), ('hr_leave', 'approved', 'cancelled'),
  ('hr_payroll_run', 'draft', 'pending'), ('hr_payroll_run', 'pending', 'draft'), ('hr_payroll_run', 'pending', 'approved'), ('hr_payroll_run', 'approved', 'paid');

-- ───────── Dự án ─────────
SELECT create_record_table('prj_project',
  $c$number text NOT NULL, code text NOT NULL CHECK (code ~ '^[A-Z0-9]{2,8}$'), name text NOT NULL CHECK (length(btrim(name)) >= 1),
     client text, manager text, status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'active', 'on_hold', 'done', 'cancelled')),
     start_date date, end_date date, budget numeric(18, 2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
     UNIQUE (tenant_id, number), UNIQUE (tenant_id, code), CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)$c$,
  'name, client, manager, status, start_date, end_date, budget');
SELECT create_record_table('prj_milestone',
  $c$project text NOT NULL, name text NOT NULL CHECK (length(btrim(name)) >= 1), due date, done boolean NOT NULL DEFAULT false,
     FOREIGN KEY (tenant_id, project) REFERENCES prj_project(tenant_id, id)$c$,
  'name, due, done');
SELECT create_record_table('prj_task',
  $c$project text NOT NULL, key text NOT NULL, title text NOT NULL CHECK (length(btrim(title)) >= 1),
     status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'review', 'done')),
     priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')), assignee text, due date, estimate numeric(8, 2) NOT NULL DEFAULT 0 CHECK (estimate >= 0), milestone text,
     UNIQUE (tenant_id, key), FOREIGN KEY (tenant_id, project) REFERENCES prj_project(tenant_id, id)$c$,
  'title, status, priority, assignee, due, estimate, milestone');
SELECT create_record_table('prj_time',
  $c$project text NOT NULL, task text, employee text NOT NULL, day date NOT NULL, hours numeric(5, 2) NOT NULL CHECK (hours > 0 AND hours <= 24),
     status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected')), sheet text,
     FOREIGN KEY (tenant_id, project) REFERENCES prj_project(tenant_id, id)$c$,
  'task, day, hours, status, sheet');
SELECT create_record_table('prj_sheet',  -- một bảng giờ cho mỗi người, tuần, dự án
  $c$employee text NOT NULL, week date NOT NULL, project text NOT NULL,
     status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected')), decided_by text,
     FOREIGN KEY (tenant_id, project) REFERENCES prj_project(tenant_id, id)$c$,
  'status, decided_by');
CREATE UNIQUE INDEX prj_sheet_week ON prj_sheet (tenant_id, employee, week, project) WHERE archived_at IS NULL;
SELECT create_record_table('prj_expense',
  $c$project text NOT NULL, day date NOT NULL, amount numeric(18, 2) NOT NULL CHECK (amount > 0), category text,
     FOREIGN KEY (tenant_id, project) REFERENCES prj_project(tenant_id, id)$c$,
  'day, amount, category');
CREATE INDEX prj_task_project ON prj_task (tenant_id, project) WHERE archived_at IS NULL;
CREATE INDEX prj_time_project ON prj_time (tenant_id, project, day) WHERE archived_at IS NULL;
INSERT INTO record_transition (tbl, from_status, to_status) VALUES
  ('prj_sheet', 'draft', 'submitted'), ('prj_sheet', 'draft', 'approved'), ('prj_sheet', 'submitted', 'approved'), ('prj_sheet', 'submitted', 'rejected'), ('prj_sheet', 'rejected', 'draft'), ('prj_sheet', 'rejected', 'submitted'),
  ('prj_time', 'draft', 'submitted'), ('prj_time', 'draft', 'approved'), ('prj_time', 'submitted', 'approved'), ('prj_time', 'submitted', 'rejected'), ('prj_time', 'rejected', 'draft'), ('prj_time', 'rejected', 'submitted'), ('prj_time', 'submitted', 'draft');
INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'project', 'DA-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;

-- ───────── Tài liệu ─────────
SELECT create_record_table('doc_folder',
  $c$name text NOT NULL CHECK (length(btrim(name)) >= 1), parent text$c$,
  'name, parent');
SELECT create_record_table('doc_document',
  $c$number text NOT NULL, title text NOT NULL CHECK (length(btrim(title)) >= 1),
     category text NOT NULL DEFAULT 'other' CHECK (category IN ('contract', 'policy', 'proposal', 'report', 'design', 'hr', 'finance', 'other')),
     status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved', 'rejected', 'archived')),
     owner text, folder text, expires date, UNIQUE (tenant_id, number)$c$,
  'title, category, status, owner, folder, expires');
CREATE INDEX doc_document_folder ON doc_document (tenant_id, folder) WHERE archived_at IS NULL;
INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'document', 'TL-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
INSERT INTO record_transition (tbl, from_status, to_status) VALUES
  ('doc_document', 'draft', 'in_review'), ('doc_document', 'draft', 'archived'), ('doc_document', 'in_review', 'approved'), ('doc_document', 'in_review', 'rejected'), ('doc_document', 'in_review', 'draft'),
  ('doc_document', 'rejected', 'draft'), ('doc_document', 'rejected', 'in_review'), ('doc_document', 'rejected', 'archived'),
  ('doc_document', 'approved', 'archived'), ('doc_document', 'approved', 'draft'), ('doc_document', 'approved', 'in_review'), ('doc_document', 'archived', 'draft');
