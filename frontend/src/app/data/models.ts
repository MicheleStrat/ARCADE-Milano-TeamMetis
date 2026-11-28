export type ContractStatus = 'DRAFT' | 'SIGNED' | 'CANCELLED';

export interface PortalContract {
  contractId: number;
  contractNumber: string;
  editionYear: number;
  status: ContractStatus;
  signedOn: string | null;
  listAmount: number | null;
  discountPct: number | null;
  netAmount: number | null;
  stands: string | null;
  depositDueOn: string | null;
  depositPaidOn: string | null;
  balanceDueOn: string | null;
  balancePaidOn: string | null;
}

export interface PortalVisit {
  editionYear: number;
  standCode: string;
  visitDate: string;
  visitHour: number;
  visits: number;
}

export interface PortalKpi {
  editionYear: number;
  contractedNet: number | null;
  sqm: number | null;
  visits: number | null;
  visitsPerSqm: number | null;
  prevYear: number | null;
  contractedNetDeltaPct: number | null;
  visitsDeltaPct: number | null;
}
