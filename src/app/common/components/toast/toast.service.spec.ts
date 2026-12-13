import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  it('auto-dismisses each toast at its type-specific timeout', fakeAsync(() => {
    service.success('Success', 'Saved');
    service.info('Info', 'Updated');
    service.warning('Warning', 'Review this');
    service.error('Error', 'Could not save');

    tick(2999);
    expect(service.toasts().length).toBe(4);

    tick(1);
    expect(service.toasts().map(toast => toast.type)).toEqual(['warning', 'error']);

    tick(999);
    expect(service.toasts().length).toBe(2);

    tick(1);
    expect(service.toasts().map(toast => toast.type)).toEqual(['error']);

    tick(1000);
    expect(service.toasts()).toEqual([]);
  }));

  it('clears the timeout when a toast is dismissed manually', fakeAsync(() => {
    service.error('Error', 'Could not save');
    const [toast] = service.toasts();

    service.dismiss(toast.id);
    tick(5000);

    expect(service.toasts()).toEqual([]);
  }));
});
