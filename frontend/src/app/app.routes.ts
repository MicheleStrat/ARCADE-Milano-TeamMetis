import { Routes } from '@angular/router';
import { areaGuard, guestGuard } from './auth/guards';
import { LoginPage } from './auth/login-page';
import { ContractPage } from './pages/contract-page';
import { Shell } from './pages/shell';
import { SummaryPage } from './pages/summary-page';
import { VisitsPage } from './pages/visits-page';

export const routes: Routes = [
  { path: 'accesso', component: LoginPage, canActivate: [guestGuard] },
  {
    path: '',
    component: Shell,
    canActivate: [areaGuard('exhibitor')],
    canActivateChild: [areaGuard('exhibitor')],
    children: [
      { path: 'riepilogo', component: SummaryPage },
      { path: 'visite', component: VisitsPage },
      { path: 'contratto', component: ContractPage },
      { path: '', pathMatch: 'full', redirectTo: 'riepilogo' },
    ],
  },
  { path: '**', redirectTo: '' },
];
