import { Notice } from './session.store';

export const NOTICE_MESSAGES: Record<NonNullable<Notice>, string> = {
  'logged-out': 'Sei uscito. Le tue sessioni sono state chiuse.',
  ended: 'Sessione terminata. Accedi di nuovo.',
  expired: 'Sessione scaduta. Accedi di nuovo.',
  'not-found': 'Espositore non trovato.',
  forbidden: 'Accesso non consentito.',
  'login-failed': 'Accesso non riuscito. Controlla che il backend sia avviato con il profilo dev.',
};
