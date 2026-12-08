import { CatalogStand, PositionType } from './public-api';

export const POSITIONS: Record<PositionType, string> = {
  LINEA: 'In linea', ANGOLO: 'Ad angolo', PENISOLA: 'A penisola', ISOLA: 'A isola',
};

export interface StandFilters {
  pavilion: string;
  position: string;
  minSqm: number | null;
  maxSqm: number | null;
}

export const filterStands = (stands: CatalogStand[], f: StandFilters) =>
  stands.filter(
    (s) =>
      (!f.pavilion || s.pavilionCode === f.pavilion) &&
      (!f.position || s.positionType === f.position) &&
      (f.minSqm === null || s.sqm >= f.minSqm) &&
      (f.maxSqm === null || s.sqm <= f.maxSqm),
  );
