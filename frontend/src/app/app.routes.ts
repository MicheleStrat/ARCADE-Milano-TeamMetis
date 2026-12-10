import { Routes } from '@angular/router';
import { areaGuard, guestGuard } from './auth/guards';
import { LoginPage } from './auth/login-page';
import { ContractPage } from './pages/contract-page';
import { HomePage } from './pages/home-page';
import { Shell } from './pages/shell';
import { SummaryPage } from './pages/summary-page';
import { VisitsPage } from './pages/visits-page';
import { CatalogPage } from './public/catalog-page';
import { FairPage } from './public/fair-page';
import { LandingPage } from './public/landing-page';
import { PublicShell } from './public/public-shell';
import { RequestPage } from './public/request-page';
import { CrowdPage } from './staff/crowd-page';
import { EntriesPage } from './staff/entries-page';
import { StaffLoginPage } from './staff/staff-login-page';
import { StaffShell } from './staff/staff-shell';
import { StandsPage } from './staff/stands-page';

const title = (page: string) => `${page} · ARCADE Milano`;

export const routes: Routes = [
  { path: 'accesso', component: LoginPage, title: title('Accesso espositori'), canActivate: [guestGuard] },
  { path: 'staff/accesso', component: StaffLoginPage, title: title('Accesso staff'), canActivate: [guestGuard] },
  {
    path: 'staff',
    component: StaffShell,
    canActivate: [areaGuard('staff')],
    canActivateChild: [areaGuard('staff')],
    children: [
      { path: 'affollamento', component: CrowdPage, title: title('Affollamento') },
      { path: 'ingressi', component: EntriesPage, title: title('Ingressi e andamento') },
      { path: 'stand', component: StandsPage, title: title('Stand') },
      { path: '', pathMatch: 'full', redirectTo: 'affollamento' },
    ],
  },
  {
    path: '',
    pathMatch: 'full',
    component: PublicShell,
    children: [{ path: '', component: FairPage, title: title('La fiera') }],
  },
  {
    path: 'espositori',
    component: PublicShell,
    children: [
      { path: '', component: LandingPage, title: title('Diventa espositore') },
      { path: 'stand', component: CatalogPage, title: title('Stand disponibili') },
      { path: 'richiesta/:codice', component: RequestPage, title: title('Richiesta stand') },
    ],
  },
  {
    path: '',
    component: Shell,
    canActivate: [areaGuard('exhibitor')],
    canActivateChild: [areaGuard('exhibitor')],
    children: [
      { path: 'home', component: HomePage, title: title('Home') },
      { path: 'riepilogo', component: SummaryPage, title: title('Riepilogo') },
      { path: 'visite', component: VisitsPage, title: title('Visite') },
      { path: 'contratto', component: ContractPage, title: title('Contratto') },
    ],
  },
  { path: '**', redirectTo: '' },
];
