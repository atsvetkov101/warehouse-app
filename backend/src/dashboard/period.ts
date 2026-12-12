export const DashboardPeriod = {
  H24: '24h',
  D7: '7d',
  D30: '30d',
  All: 'all',
} as const;

export type DashboardPeriod = (typeof DashboardPeriod)[keyof typeof DashboardPeriod];

export const DASHBOARD_PERIODS = ['24h', '7d', '30d', 'all'] as const;

/** Начало периода (undefined — без ограничения, «all»). */
export function periodToFrom(period: DashboardPeriod): Date | undefined {
  const now = Date.now();
  switch (period) {
    case DashboardPeriod.H24:
      return new Date(now - 24 * 60 * 60 * 1000);
    case DashboardPeriod.D7:
      return new Date(now - 7 * 24 * 60 * 60 * 1000);
    case DashboardPeriod.D30:
      return new Date(now - 30 * 24 * 60 * 60 * 1000);
    case DashboardPeriod.All:
      return undefined;
  }
}
