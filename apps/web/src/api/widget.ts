import { api } from './client';
import type {
  CreateWidgetResult,
  InvestorWidget,
  WidgetIntakeInfo,
  WidgetLead,
} from '@/types/api';

export interface WidgetLeadInput {
  founderName: string;
  email: string;
  company?: string;
  pitch: string;
}

export const widgetApi = {
  list() {
    return api
      .get<{ widgets: InvestorWidget[] }>('/api/widgets')
      .then((r) => r.data.widgets);
  },
  create(originAllowlist: string[]) {
    return api
      .post<CreateWidgetResult>('/api/widgets', { originAllowlist })
      .then((r) => r.data);
  },
  rotate(id: string) {
    return api
      .post<{ secret: string }>(`/api/widgets/${id}/rotate`)
      .then((r) => r.data.secret);
  },
  /** Pitch submissions received across this investor's widgets. */
  leads() {
    return api
      .get<{ leads: WidgetLead[] }>('/api/widgets/leads')
      .then((r) => r.data.leads);
  },
  /** Public — metadata for the embedded intake form. */
  intakeInfo(keyId: string) {
    return api
      .get<WidgetIntakeInfo>(`/api/widget-intake/${keyId}`)
      .then((r) => r.data);
  },
  /** Public — anonymous founder submits a pitch through the widget. */
  submitLead(keyId: string, data: WidgetLeadInput) {
    return api
      .post<{ id: string }>(`/api/widget-intake/${keyId}`, data)
      .then((r) => r.data);
  },
};
