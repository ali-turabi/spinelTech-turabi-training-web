import { Directive, ElementRef, inject, output } from '@angular/core';

@Directive({
  selector: '[appClickOutside]',
  standalone: true,
  host: { '(document:click)': 'onDocumentClick($event)' },
})
export class ClickOutsideDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly appClickOutside = output<MouseEvent>();

  onDocumentClick(event: MouseEvent): void {
    if (!event.composedPath().includes(this.host)) this.appClickOutside.emit(event);
  }
}
