import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DashboardNavComponent } from './dashboard-nav.component';

describe('DashboardNavComponent account navigation', () => {
  let fixture: ComponentFixture<DashboardNavComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardNavComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardNavComponent);
  });

  it('routes Admin profile and session links to their protected pages', () => {
    fixture.componentRef.setInput('role', 'Admin');
    fixture.detectChanges();

    const anchors = fixture.nativeElement.querySelectorAll('.account-nav a') as NodeListOf<HTMLAnchorElement>;
    const links = Array.from(anchors, link => link.getAttribute('href'));

    expect(links).toEqual(['/admin/sessions', '/admin/profile']);
  });

  it('keeps Customer profile and session links on the shared account pages', () => {
    fixture.componentRef.setInput('role', 'Customer');
    fixture.detectChanges();

    const anchors = fixture.nativeElement.querySelectorAll('.account-nav a') as NodeListOf<HTMLAnchorElement>;
    const links = Array.from(anchors, link => link.getAttribute('href'));

    expect(links).toEqual(['/account/sessions', '/account/profile']);
  });
});
