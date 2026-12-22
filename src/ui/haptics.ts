/**
 * Safari has no vibration API, but flipping a native switch gives a light tap
 * on recent iPhones. Where that does not work, nothing happens.
 */
let label: HTMLLabelElement | undefined;

export function tap() {
  if (navigator.vibrate) {
    navigator.vibrate(12);
    return;
  }
  if (!label) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    label.append(input);
    document.head.append(label);
  }
  label.click();
}
