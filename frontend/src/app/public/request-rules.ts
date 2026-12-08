import { StandRequest } from './public-api';

/** Errori per campo, con gli stessi nomi usati dal backend. Il backend ricontrolla tutto. */
export function validateRequest(r: StandRequest): Record<string, string> {
  const errors: Record<string, string> = {};
  const text = (field: 'companyName' | 'city' | 'contactName' | 'email', max: number) => {
    const value = r[field].trim();
    if (!value) errors[field] = 'Obbligatorio';
    else if (value.length > max) errors[field] = `Al massimo ${max} caratteri`;
  };
  text('companyName', 200);
  if (!/^[0-9A-Z]{8,14}$/.test(r.vatNumber.replace(/\s/g, '').toUpperCase())) {
    errors['vatNumber'] = 'Da 8 a 14 lettere o cifre';
  }
  if (r.categoryId === null) errors['categoryId'] = 'Scegli una categoria';
  text('city', 100);
  text('contactName', 100);
  text('email', 200);
  if (!errors['email'] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email.trim())) {
    errors['email'] = 'Indirizzo non valido';
  }
  if (!r.privacyAccepted) errors['privacyAccepted'] = 'Presa visione obbligatoria';
  return errors;
}
