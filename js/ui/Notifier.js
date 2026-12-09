// Displays auto-dismissing success and error toast notifications in the UI.
export class Notifier {
  static #DURATION_MS = 3500;

  // Shows a success toast message.
  static success(msg) {
    Notifier.#show(msg, 'success');
  }

  // Shows an error toast message.
  static error(msg) {
    Notifier.#show(msg, 'error');
  }

  static #show(msg, variant) {
    const container = document.querySelector('[data-toast-container]');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${variant}`;
    toast.setAttribute('role', 'status');
    toast.textContent = String(msg ?? '');

    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, Notifier.#DURATION_MS);
  }
}
