import type { FormFillMode } from '../../shared/types/module';
import { generateFakeValueForField } from '../../shared/utils/fakeData';

function setNativeControlValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;

  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }

  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function fillFormsOnPage(mode: FormFillMode): { filledCount: number } {
  const controls = document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('input, textarea, select');

  let filledCount = 0;

  controls.forEach((ctrl, idx) => {
    if (ctrl.closest('#sqa-hub-shadow-root')) return;
    if (ctrl.disabled) return;
    if ('readOnly' in ctrl && ctrl.readOnly) return;

    const style = window.getComputedStyle(ctrl);
    if (style.display === 'none' || style.visibility === 'hidden') return;

    if (ctrl instanceof HTMLSelectElement) {
      const validOptions = Array.from(ctrl.options).filter((o) => !o.disabled && o.value !== '');
      if (validOptions.length > 0) {
        const chosen = mode === 'edge' ? validOptions[validOptions.length - 1] : validOptions[0];
        setNativeControlValue(ctrl, chosen.value);
        filledCount++;
      }
      return;
    }

    const type = (ctrl.getAttribute('type') || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'file'].includes(type)) return;

    if (ctrl instanceof HTMLInputElement && (type === 'checkbox' || type === 'radio')) {
      ctrl.checked = mode !== 'edge';
      ctrl.dispatchEvent(new Event('change', { bubbles: true }));
      filledCount++;
      return;
    }

    const value = generateFakeValueForField(
      {
        type,
        name: ctrl.getAttribute('name') || '',
        id: ctrl.id,
        placeholder: ctrl.getAttribute('placeholder') || '',
        tagName: ctrl.tagName
      },
      mode,
      idx + 1
    );

    setNativeControlValue(ctrl, value);
    filledCount++;
  });

  return { filledCount };
}
