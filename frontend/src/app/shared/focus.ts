/** Dopo un valore rifiutato si torna nel campo, pronti a correggerlo. */
export function focusField(submit: Event): void {
  const input = (submit.target as HTMLFormElement).querySelector('input');
  input?.focus();
  input?.select();
}
