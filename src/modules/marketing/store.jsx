// Marketing store (vvs-marketing-v1:<tenant>): leads with consent, scoring rules, segments, campaigns and attribution touches.
// A lead that reaches the MQL score is announced as marketing.lead.qualified for the CRM.
import { useMemo } from 'react';
import { publish } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useNotifications, useStore as usePlatform } from '../../platform/store';
import { createModStore } from '../../ui/modkit';
import { uid } from '../../ui/kitlib.js';
import { audience, leadScore, simulate } from './logic';
import { seedMarketing } from './data/seed';

export const mk = createModStore('marketing', seedMarketing);
export const MarketingProvider = mk.Provider;
export const useMk = mk.useMod;

export const CP_STATUS = { draft: ['marketing.cp.draft', 'grey'], done: ['marketing.cp.done', 'green'] };
export const CHANNELS = ['email', 'zalo', 'sms', 'event'];
export const SOURCES = ['web', 'webinar', 'event', 'email', 'zalo'];

export function useMkActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const notes = useNotifications('marketing');
  const store = mk.useStoreApi();
  return useMemo(() => {
    const st = () => store.getState();
    const qualify = (lead) => {
      const s = st();
      const score = leadScore(lead, s.rules);
      if (score >= s.settings.mql && lead.status === 'new' && lead.consent && !lead.unsubscribed) {
        s.patch('leads', lead.id, { status: 'mql' });
        publish('marketing.lead.qualified', { tenantId, name: lead.name, company: lead.company, email: lead.email, score, source: lead.source });
        notes.add({ kind: 'lead', title: `${lead.name} (${lead.company}) is a marketing-qualified lead: ${score}`, page: 'marketing-leads', params: { lead: lead.id } });
      }
    };
    return {
      /** web form / event scan: a new lead with its consent */
      capture: (f) => {
        const lead = { id: uid('ld'), email: '', role: 'staff', unsubscribed: false, status: 'new', createdAt: TODAY_ISO, campaign: null, ...f, size: Number(f.size) || 0, visits: Number(f.visits) || 1, consent: !!f.consent };
        st().upsert('leads', lead);
        qualify(lead);
        return lead;
      },
      saveLead: (l) => { st().upsert('leads', l); qualify(l); },
      unsubscribe: (id) => st().patch('leads', id, { unsubscribed: true }),
      saveRule: (r) => st().upsert('rules', { ...r, id: r.id || uid('r'), points: Number(r.points) || 0 }),
      removeRule: (id) => st().remove('rules', id),
      /** re-score everyone after the rules changed */
      rescore: () => st().leads.forEach(qualify),
      saveSegment: (g) => st().upsert('segments', { ...g, id: g.id || uid('sg') }),
      saveCampaign: (c) => st().upsert('campaigns', { id: uid('cp'), status: 'draft', spend: 0, sent: 0, opens: 0, clicks: 0, leads: 0, revenue: 0, ...c, budget: Number(c.budget) || 0 }),
      /** send: only people with consent who did not unsubscribe, spend is the budget used */
      send: (id) => {
        const s = st();
        const c = s.campaigns.find((x) => x.id === id);
        const seg = s.segments.find((x) => x.id === c.segment);
        const n = audience(s.leads, seg).length;
        const r = simulate(c.channel, n);
        s.patch('campaigns', id, { ...r, status: 'done', startedAt: TODAY_ISO, spend: c.spend || Math.round(c.budget * 0.8) });
        publish('marketing.campaign.sent', { tenantId, campaign: c.name, audience: n });
        return r;
      },
      recordRevenue: (id, revenue) => st().patch('campaigns', id, { revenue: Number(revenue) || 0 }),
      setModel: (model) => st().put({ settings: { ...st().settings, model } }),
    };
  }, [store, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}
