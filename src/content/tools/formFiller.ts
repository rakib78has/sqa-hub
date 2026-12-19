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

/**
 * Sets a checkbox or radio the way a user's click does. click() fires click, input and
 * change; React reads checkbox and radio changes from the click event, so setting
 * `checked` and firing `change` leaves a React form's state unchanged.
 */
function clickToChecked(el: HTMLInputElement, checked: boolean): void {
  if (el.checked !== checked) el.click();
}

export function fillFormsOnPage(mode: FormFillMode): { filledCount: number } {
  const controls = document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('input, textarea, select');

  let filledCount = 0;
  // Radios that share a name in the same form are one choice: answer it once.
  const radioGroupsSeen = new Set<string>();
  const formIds = new Map<HTMLFormElement, number>();
  const radioGroupKey = (radio: HTMLInputElement, idx: number): string => {
    if (!radio.name) return `solo:${idx}`;
    let formId = -1;
    if (radio.form) {
      formId = formIds.get(radio.form) ?? formIds.size;
      formIds.set(radio.form, formId);
    }
    return `${formId}:${radio.name}`;
  };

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

    if (ctrl instanceof HTMLInputElement && type === 'checkbox') {
      // Edge mode leaves every box unticked: the "required box not ticked" case.
      clickToChecked(ctrl, mode !== 'edge');
      filledCount++;
      return;
    }

    if (ctrl instanceof HTMLInputElement && type === 'radio') {
      const group = radioGroupKey(ctrl, idx);
      const firstInGroup = !radioGroupsSeen.has(group);
      radioGroupsSeen.add(group);
      if (mode === 'edge') {
        // Edge mode leaves the choice empty. No click can clear a radio, so this is set
        // directly: a React form may still hold its old choice.
        if (ctrl.checked) {
          ctrl.checked = false;
          ctrl.dispatchEvent(new Event('input', { bubbles: true }));
          ctrl.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else if (firstInGroup) {
        clickToChecked(ctrl, true);
      }
      if (firstInGroup) filledCount++;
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
