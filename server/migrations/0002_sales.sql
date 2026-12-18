-- Bán hàng: đơn bán và phiếu giao (DB Plan v2, mục 2.6). Tiền theo mục 2.2: numeric(18,2), VND là số nguyên.

CREATE TABLE sales_order (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text,                                   -- rỗng khi nháp, cấp khi xác nhận
  partner_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'delivering', 'delivered', 'cancelled')),
  order_date date NOT NULL,
  delivery_date date,
  currency char(3) NOT NULL,
  fx_rate numeric(18,6) NOT NULL DEFAULT 1 CHECK (fx_rate > 0),
  net numeric(18,2) NOT NULL DEFAULT 0,
  vat numeric(18,2) NOT NULL DEFAULT 0,
  total numeric(18,2) NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, owner_id) REFERENCES app_user(tenant_id, id),
  CHECK (currency <> 'VND' OR (net = trunc(net) AND vat = trunc(vat) AND total = trunc(total)))
);
CREATE UNIQUE INDEX sales_order_number ON sales_order (tenant_id, number) WHERE number IS NOT NULL;
CREATE INDEX sales_order_status ON sales_order (tenant_id, status, order_date DESC);

CREATE TABLE sales_order_line (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  line_no int NOT NULL,
  product_id uuid,
  name text NOT NULL,
  unit text NOT NULL DEFAULT '',
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  delivered_qty numeric(18,3) NOT NULL DEFAULT 0 CHECK (delivered_qty >= 0),
  unit_price numeric(18,2) NOT NULL CHECK (unit_price >= 0),
  discount_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct BETWEEN 0 AND 100),
  vat_code text NOT NULL CHECK (vat_code IN ('exempt', '0', '5', '8', '10')),
  vat_rate numeric(5,2) NOT NULL,                -- chụp lại lúc ghi
  net numeric(18,2) NOT NULL,
  vat numeric(18,2) NOT NULL,
  total numeric(18,2) NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, order_id, line_no),
  FOREIGN KEY (tenant_id, order_id) REFERENCES sales_order(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id),
  CHECK (delivered_qty <= qty)                   -- không giao vượt số đặt, chặn ngay ở CSDL
);

CREATE TABLE delivery (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  order_id uuid NOT NULL,
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, order_id) REFERENCES sales_order(tenant_id, id)
);

CREATE TABLE delivery_line (
  tenant_id uuid NOT NULL,
  delivery_id uuid NOT NULL,
  order_line_id uuid NOT NULL,
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  PRIMARY KEY (tenant_id, delivery_id, order_line_id),
  FOREIGN KEY (tenant_id, delivery_id) REFERENCES delivery(tenant_id, id),
  FOREIGN KEY (tenant_id, order_line_id) REFERENCES sales_order_line(tenant_id, id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_order', 'sales_order_line', 'delivery', 'delivery_line'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON sales_order, sales_order_line TO erp_app;
GRANT SELECT, INSERT ON delivery, delivery_line TO erp_app;
