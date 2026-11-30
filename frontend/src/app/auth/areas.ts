import { Area } from './session.store';

export const loginPath = (area: Area) => (area === 'staff' ? '/staff/accesso' : '/accesso');
export const homePath = (area: Area) => (area === 'staff' ? '/staff/affollamento' : '/riepilogo');
