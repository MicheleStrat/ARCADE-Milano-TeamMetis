import { Routes } from '@angular/router';
import { areaGuard, guestGuard } from './auth/guards';
import { LoginPage } from './auth/login-page';
import { ContractPage } from './pages/contract-page';
import { Shell } from './pages/shell';
import { SummaryPage } from './pages/summary-page';
import { VisitsPage } from './pages/visits-page';
import { CrowdPage } from './staff/crowd-page';
import { EntriesPage } from './staff/entries-page';
import { StaffLoginPage } from './staff/staff-login-page';
import { StaffShell } from './staff/staff-shell';
import { StandsPage } from './staff/stands-page';

export const routes: Routes = [
  { path: 'accesso', component: LoginPage, canActivate: [guestGuard] },
  { path: 'staff/accesso', component: StaffLoginPage, canActivate: [guestGuard] },
  {
    path: 'staff',
    component: StaffShell,
    canActivate: [areaGuard('staff')],
    canActivateChild: [areaGuard('staff')],
    children: [
      { path: 'affollamento', component: CrowdPage },
      { path: 'ingressi', component: EntriesPage },
      { path: 'stand', component: StandsPage },
      { path: '', pathMatch: 'full', redirectTo: 'affollamento' },
    ],
  },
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
