import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/layout/app-shell.component').then((m) => m.AppShellComponent),
    children: [
      {
        path: 'dashboard',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'entregas',
        loadComponent: () =>
          import('./features/daily-orders/daily-orders.component').then(
            (m) => m.DailyOrdersComponent,
          ),
      },
      {
        path: 'precios',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/weekly-prices/weekly-prices.component').then(
            (m) => m.WeeklyPricesComponent,
          ),
      },
      {
        path: 'conciliacion',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/reconciliation/reconciliation.component').then(
            (m) => m.ReconciliationComponent,
          ),
      },
      {
        path: 'verduras',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/vegetables/vegetables.component').then(
            (m) => m.VegetablesComponent,
          ),
      },
      {
        path: 'usuarios',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/users/users.component').then((m) => m.UsersComponent),
      },
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    ],
  },
  { path: '**', redirectTo: '' },
];
