/** La cache "indietro/avanti" conserva la memoria della pagina: ricaricando si perdono token e dati. */
export function reloadOnRestore(target: EventTarget, reload: () => void): void {
  target.addEventListener('pageshow', (event) => {
    if ((event as PageTransitionEvent).persisted) reload();
  });
}
