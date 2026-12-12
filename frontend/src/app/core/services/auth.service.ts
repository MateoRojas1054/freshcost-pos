import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthUser } from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly _user = signal<AuthUser | null>(null);
  private readonly _initialized = signal(false);
  private readonly _coldStartNotice = signal(false);
  private inFlightInit: Promise<AuthUser | null> | null = null;

  readonly user = this._user.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly coldStartNotice = this._coldStartNotice.asReadonly();

  readonly isAuthenticated = computed(() => this._user() !== null);
  readonly isAdmin = computed(() => this._user()?.role === 'admin');
  readonly isOperator = computed(() => this._user()?.role === 'operator');

  async init(): Promise<AuthUser | null> {
    if (this._initialized()) {
      return this._user();
    }
    if (this.inFlightInit) {
      return this.inFlightInit;
    }

    const timer = setTimeout(() => this._coldStartNotice.set(true), 2500);
    this.inFlightInit = (async () => {
      try {
        const res = await firstValueFrom(this.http.get<{ user: AuthUser }>('/api/auth/me'));
        this._user.set(res.user);
        return res.user;
      } catch {
        this._user.set(null);
        return null;
      } finally {
        clearTimeout(timer);
        this._coldStartNotice.set(false);
        this._initialized.set(true);
        this.inFlightInit = null;
      }
    })();

    return this.inFlightInit;
  }

  async login(email: string, password: string): Promise<AuthUser> {
    const timer = setTimeout(() => this._coldStartNotice.set(true), 2500);
    try {
      await firstValueFrom(this.http.get('/sanctum/csrf-cookie', { responseType: 'text' }));
      const res = await firstValueFrom(
        this.http.post<{ user: AuthUser }>('/api/auth/login', { email, password }),
      );
      this._user.set(res.user);
      this._initialized.set(true);
      return res.user;
    } finally {
      clearTimeout(timer);
      this._coldStartNotice.set(false);
    }
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', {}));
    } finally {
      this.clearSession();
    }
  }

  clearSession(): void {
    this._user.set(null);
    this._initialized.set(true);
  }
}
