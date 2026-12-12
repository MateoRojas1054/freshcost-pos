import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.init();

  if (!user) {
    return router.createUrlTree(['/login']);
  }
  return true;
};

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.init();

  if (!user) {
    return router.createUrlTree(['/login']);
  }
  if (user.role !== 'admin') {
    return router.createUrlTree(['/entregas']);
  }
  return true;
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.init();

  if (user) {
    return router.createUrlTree([user.role === 'admin' ? '/dashboard' : '/entregas']);
  }
  return true;
};
