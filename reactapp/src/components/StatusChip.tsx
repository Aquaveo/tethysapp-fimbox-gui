// reactapp/src/components/StatusChip.tsx — run and area status pills.
import type { AreaStatus, RunStatus } from '../api/types';
import { STATUS_LABEL } from '../sim/catalog';

export default function StatusChip({ status }: { status: RunStatus }) {
  return <span className={`st st-${status}`}>{STATUS_LABEL[status]}</span>;
}

export const AREA_STATUS_LABEL: Record<AreaStatus, string> = {
  ready: 'Ready',
  building: 'Building now',
  not_built: 'Not built yet',
};

export const AREA_STATUS_COLOR: Record<AreaStatus, string> = {
  ready: '#2f9e6e',
  building: '#e8a317',
  not_built: '#8a99a3',
};

export function AreaChip({ status }: { status: AreaStatus }) {
  return <span className={`st st-area-${status}`}>{AREA_STATUS_LABEL[status]}</span>;
}
