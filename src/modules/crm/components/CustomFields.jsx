// Custom fields (Q60): a CRM admin defines extra fields for contacts, deals and companies; everyone fills them in.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Btn, cx, inputCls } from '../../../ui/ui';
import { useStore } from '../store';

export const FIELD_ENTITIES = { contact: 'Contacts', deal: 'Deals', company: 'Companies' };
const TYPES = { text: 'Text', number: 'Number', date: 'Date', select: 'Choice list' };

/** Settings card body: list, add and remove field definitions */
export function CustomFieldsEditor({ fields, onChange, editable }) {
  const [f, setF] = useState({ entity: 'deal', label: '', type: 'text', options: '' });
  const add = () => {
    const label = f.label.trim();
    if (!label) return;
    const options = f.type === 'select' ? f.options.split(',').map((x) => x.trim()).filter(Boolean) : undefined;
    onChange([...fields, { id: `cf${Date.now().toString(36)}`, entity: f.entity, label, type: f.type, ...(options ? { options } : {}) }]);
    setF((s) => ({ ...s, label: '', options: '' }));
  };
  return (
    <div className="mt-3 space-y-3">
      {fields.length === 0 && <p className="rounded-xl bg-white px-3 py-3 text-[12.5px] text-ink-3 ring-1 ring-black/[.04]">No custom fields yet.</p>}
      {fields.map((x) => (
        <div key={x.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
          <span className="min-w-0 flex-1 text-[13px]">
            <span className="font-semibold text-ink">{x.label}</span>
            <span className="text-ink-4">
              {' '}
              · {FIELD_ENTITIES[x.entity]} · {TYPES[x.type]}
              {x.options ? `: ${x.options.join(', ')}` : ''}
            </span>
          </span>
          {editable && (
            <button type="button" aria-label={`Remove ${x.label}`} onClick={() => onChange(fields.filter((y) => y.id !== x.id))} className="grid h-7 w-7 place-items-center rounded-full text-ink-4 hover:bg-black/5 hover:text-ink">
              <Trash2 size={13} />
            </button>
          )}
        </div>
      ))}
      {editable && (
        <div className="flex flex-wrap items-end gap-2">
          <select aria-label="Field applies to" value={f.entity} onChange={(e) => setF((s) => ({ ...s, entity: e.target.value }))} className={cx(inputCls, '!h-9 !w-[130px]')}>
            {Object.entries(FIELD_ENTITIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input aria-label="Field name" value={f.label} onChange={(e) => setF((s) => ({ ...s, label: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Field name, e.g. Contract term" className={cx(inputCls, '!h-9 min-w-[180px] flex-1')} />
          <select aria-label="Field type" value={f.type} onChange={(e) => setF((s) => ({ ...s, type: e.target.value }))} className={cx(inputCls, '!h-9 !w-[130px]')}>
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {f.type === 'select' && <input aria-label="Choices" value={f.options} onChange={(e) => setF((s) => ({ ...s, options: e.target.value }))} placeholder="Choices, comma-separated" className={cx(inputCls, '!h-9 min-w-[180px] flex-1')} />}
          <Btn variant="soft" icon={Plus} disabled={!f.label.trim()} onClick={add}>
            Add field
          </Btn>
        </div>
      )}
    </div>
  );
}

/** Record panel section: the entity's custom fields, saved one by one (blur / change) */
export function CustomFieldsForm({ entity, values = {}, onSave, editable }) {
  const { state } = useStore();
  const fields = (state.settings.customFields || []).filter((x) => x.entity === entity);
  if (!fields.length) return null;
  const save = (id, v) => (values[id] ?? '') !== v && onSave({ ...values, [id]: v });
  return (
    <div>
      <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">Additional fields</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {fields.map((x) => (
          <label key={x.id} className="block">
            <span className="mb-1 block text-[11.5px] font-semibold text-ink-3">{x.label}</span>
            {x.type === 'select' ? (
              <select disabled={!editable} value={values[x.id] || ''} onChange={(e) => save(x.id, e.target.value)} className={cx(inputCls, '!h-9')}>
                <option value="">—</option>
                {x.options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input key={values[x.id] ?? ''} disabled={!editable} type={x.type === 'number' ? 'number' : x.type === 'date' ? 'date' : 'text'} defaultValue={values[x.id] || ''} onBlur={(e) => save(x.id, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className={cx(inputCls, '!h-9')} />
            )}
          </label>
        ))}
      </div>
    </div>
  );
}
