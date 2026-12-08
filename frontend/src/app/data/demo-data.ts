import { PortalContract, PortalKpi, PortalVisit } from './models';

// DATI INVENTATI, usati solo dai test: non descrivono nessun espositore reale.
export const DEMO_CONTRACTS: PortalContract[] = [
  { contractId: 3, contractNumber: 'DEMO-2026-001', editionYear: 2026, status: 'SIGNED', signedOn: '2026-10-20',
    listAmount: 12000, discountPct: 0.05, netAmount: 11400, stands: 'DEMO-01',
    depositDueOn: '2026-11-04', depositPaidOn: null, balanceDueOn: '2026-12-30', balancePaidOn: null },
  { contractId: 2, contractNumber: 'DEMO-2025-001', editionYear: 2025, status: 'SIGNED', signedOn: '2025-09-02',
    listAmount: 9000, discountPct: 0, netAmount: 9000, stands: 'DEMO-02',
    depositDueOn: '2025-09-17', depositPaidOn: '2025-09-15', balanceDueOn: '2025-11-18', balancePaidOn: '2025-11-10' },
  { contractId: 1, contractNumber: 'DEMO-2024-001', editionYear: 2024, status: 'CANCELLED', signedOn: null,
    listAmount: 8000, discountPct: 0, netAmount: 8000, stands: null,
    depositDueOn: null, depositPaidOn: null, balanceDueOn: null, balancePaidOn: null },
];

const visit = (editionYear: number, standCode: string, day: number, visitHour: number, visits: number): PortalVisit =>
  ({ editionYear, standCode, visitDate: `${editionYear}-12-${day}`, visitHour, visits });

export const DEMO_VISITS: PortalVisit[] = [
  visit(2025, 'DEMO-02', 12, 10, 34), visit(2025, 'DEMO-02', 12, 11, 58), visit(2025, 'DEMO-02', 12, 15, 41),
  visit(2025, 'DEMO-02', 13, 10, 62), visit(2025, 'DEMO-02', 13, 12, 77), visit(2025, 'DEMO-02', 14, 16, 29),
  visit(2024, 'DEMO-03', 13, 11, 47), visit(2024, 'DEMO-03', 14, 15, 53),
];

export const DEMO_KPI: PortalKpi[] = [
  { editionYear: 2024, contractedNet: 8000, sqm: 32, visits: 100, visitsPerSqm: 3.13,
    prevYear: null, contractedNetDeltaPct: null, visitsDeltaPct: null },
  { editionYear: 2025, contractedNet: 9000, sqm: null, visits: 301, visitsPerSqm: null,
    prevYear: 2024, contractedNetDeltaPct: 12.5, visitsDeltaPct: 201 },
];
