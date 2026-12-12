import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { AuthService } from './core/services/auth.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();
  });

  it('should create the app and display the initial pre-login splash screen while auth initializes', () => {
    const auth = TestBed.inject(AuthService);
    vi.spyOn(auth, 'init').mockReturnValue(new Promise(() => {}));

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.componentInstance).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('FreshCost · Control de Insumos');
    expect(compiled.textContent).toContain('Verificando sesión…');
  });
});
