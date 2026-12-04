import type { FormDraftField } from '../../shared/types/module';

function getFieldKey(el: Element, idx: number): string {
  return (
    el.getAttribute('data-testid') ||
    el.id ||
    el.getAttribute('name') ||
    `sqa-field-${idx}`
  );
}

export function captureFormDraftFields(): FormDraftField[] {
  const controls = document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('input, textarea, select');

  const fields: FormDraftField[] = [];
  controls.forEach((ctrl, idx) => {
    if (ctrl.closest('#sqa-hub-shadow-root')) return;
    const type = (ctrl.getAttribute('type') || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'password', 'file'].includes(type)) return;

    fields.push({
      key: getFieldKey(ctrl, idx),
      tag: ctrl.tagName.toLowerCase(),
      type,
      value: ctrl.value,
      ...(ctrl instanceof HTMLInputElement && (type === 'checkbox' || type === 'radio')
        ? { checked: ctrl.checked }
        : {})
    });
  });
  return fields;
}

export function restoreFormDraftFields(fields: FormDraftField[]): number {
  const controls = Array.from(
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input, textarea, select'
    )
  ).filter((c) => !c.closest('#sqa-hub-shadow-root'));

  const byKey = new Map<string, FormDraftField>(fields.map((f) => [f.key, f]));
  let restored = 0;

  controls.forEach((ctrl, idx) => {
    const key = getFieldKey(ctrl, idx);
    const saved = byKey.get(key);
    if (!saved) return;

    if (
      ctrl instanceof HTMLInputElement &&
      (saved.type === 'checkbox' || saved.type === 'radio') &&
      typeof saved.checked === 'boolean'
    ) {
      ctrl.checked = saved.checked;
      ctrl.dispatchEvent(new Event('change', { bubbles: true }));
      restored++;
      return;
    }

    const proto =
      ctrl instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : ctrl instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(ctrl, saved.value);
    else ctrl.value = saved.value;

    ctrl.dispatchEvent(new Event('input', { bubbles: true }));
    ctrl.dispatchEvent(new Event('change', { bubbles: true }));
    restored++;
  });

  return restored;
}
