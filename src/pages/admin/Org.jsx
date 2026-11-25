import { ChevronsDownUp, ChevronsUpDown, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AddDeptModal from '../../components/admin/org/AddDeptModal';
import DeptDetail from '../../components/admin/org/DeptDetail';
import DeptTree from '../../components/admin/org/DeptTree';
import OrgChart from '../../components/admin/org/OrgChart';
import { childrenOf } from '../../components/admin/org/deptUtils';
import { useAdminCan, useDirectory } from '../../components/admin/common';
import { Note } from '../../components/admin/users/shared';
import { Btn, Card, PageHeader, Reveal, Segmented, cx, useSize } from '../../components/ui';
import { useI18n } from '../../i18n';
import { deptSubtree } from '../../lib/access';

export default function AdminOrg({ onNavigate, params }) {
  const { t } = useI18n();
  const can = useAdminCan();
  const { departments, users, org, deptById } = useDirectory();
  const kids = useMemo(() => childrenOf(departments), [departments]);
  const root = kids.__top[0];
  const withChildren = useMemo(() => departments.filter((d) => (kids[d.id] || []).length).map((d) => d.id), [departments, kids]);

  const [selectedId, setSelectedId] = useState(() => (params?.dept && deptById[params.dept] ? params.dept : root?.id));
  const [view, setView] = useState(params?.view === 'chart' ? 'chart' : 'tree');
  const [expanded, setExpanded] = useState(() => new Set(withChildren));
  const [addOpen, setAddOpen] = useState(false);
  const detailRef = useRef(null);
  // two columns only when the content area (not the viewport) has room for the tree and a usable detail card
  const [pageBox, page] = useSize();
  const twoCol = page.w >= 700;
  const twoColRef = useRef(twoCol);
  twoColRef.current = twoCol;

  // people per department, sub-departments included
  const counts = useMemo(() => {
    const c = {};
    for (const d of departments) {
      const sub = deptSubtree(d.id, departments);
      c[d.id] = users.filter((u) => sub.has(u.dept)).length;
    }
    return c;
  }, [departments, users]);

  // selecting reveals the department in the tree (its ancestors open up)
  const select = useCallback(
    (id, opts = {}) => {
      if (!id || !deptById[id]) return;
      setSelectedId(id);
      setExpanded((s) => {
        const n = new Set(s);
        for (let cur = deptById[deptById[id].parent]; cur; cur = deptById[cur.parent]) n.add(cur.id);
        return n.size === s.size ? s : n;
      });
      // phones and tablets stack the detail under the tree: bring it into view after a pick
      if (opts.scroll !== false && !twoColRef.current && detailRef.current) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    },
    [deptById],
  );
  useEffect(() => {
    if (params?.dept) select(params.dept, { scroll: false });
    if (params?.view === 'chart' || params?.view === 'tree') setView(params.view);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  // a department created a moment ago isn't in deptById yet: select it and open its parent chain directly
  const created = (id, parent) => {
    setSelectedId(id);
    setExpanded((s) => {
      const n = new Set(s);
      for (let cur = deptById[parent]; cur; cur = deptById[cur.parent]) n.add(cur.id);
      return n;
    });
  };
  const selected = deptById[selectedId] || root;
  const canEdit = can('org', 'edit');
  const subtitle = t('adminOrg.subtitle', { departments: t('adminOrg.departments', { count: departments.length }), people: t('adminOrg.people', { count: users.length }), org: org.name });
  const allOpen = withChildren.every((id) => expanded.has(id));

  const detail = (
    <div ref={detailRef} className="scroll-mt-3">
      <DeptDetail dept={selected} kids={kids} counts={counts} onSelect={(id) => select(id, { scroll: false })} onNavigate={onNavigate} />
    </div>
  );

  return (
    <div ref={pageBox} className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={t('adminOrg.title')}
        subtitle={subtitle}
        actions={
          canEdit && (
            <Btn icon={Plus} onClick={() => setAddOpen(true)}>
              {t('adminOrg.addDept')}
            </Btn>
          )
        }
      />

      <Reveal i={1} className="flex flex-wrap items-center justify-between gap-2.5">
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          className="bg-[#f1f3f2]"
          options={[
            { value: 'tree', label: t('adminOrg.views.tree') },
            { value: 'chart', label: t('adminOrg.views.chart') },
          ]}
        />
        {view === 'tree' && withChildren.length > 0 && (
          <button type="button" onClick={() => setExpanded(allOpen ? new Set([root?.id].filter(Boolean)) : new Set(withChildren))} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-ink-3 transition hover:bg-black/[.04] hover:text-ink">
            {allOpen ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
            {allOpen ? t('adminOrg.collapseAll') : t('adminOrg.expandAll')}
          </button>
        )}
      </Reveal>
      {!canEdit && (
        <Reveal i={1}>
          <Note tone="grey">{t('admin.readOnly')}</Note>
        </Reveal>
      )}

      {view === 'tree' ? (
        <Reveal i={2} className={cx('grid items-start gap-4', twoCol && (page.w >= 1100 ? 'grid-cols-[330px_minmax(0,1fr)]' : page.w >= 900 ? 'grid-cols-[290px_minmax(0,1fr)]' : 'grid-cols-[256px_minmax(0,1fr)]'))}>
          <Card className={cx('p-2', twoCol && 'sticky top-3')}>
            <DeptTree kids={kids} counts={counts} selectedId={selected?.id} onSelect={select} expanded={expanded} setExpanded={setExpanded} />
            <p className="px-2 pb-1 pt-2 text-[11px] text-ink-4 max-sm:hidden">{t('adminOrg.tree.hint')}</p>
          </Card>
          {detail}
        </Reveal>
      ) : (
        <Reveal i={2} className="space-y-4">
          <Card className="p-4 sm:p-5">
            <OrgChart kids={kids} counts={counts} selectedId={selected?.id} onSelect={(id) => select(id, { scroll: false })} />
          </Card>
          {detail}
        </Reveal>
      )}

      {canEdit && <AddDeptModal open={addOpen} onClose={() => setAddOpen(false)} defaultParent={selected?.id} onCreated={created} />}
    </div>
  );
}
