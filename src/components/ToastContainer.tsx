import React from 'react';
import { useAdmin } from '../context/AdminContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useAdmin();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const toneStyles =
          toast.tone === 'error'
            ? 'bg-error-tint border-error/40 text-on-error-tint'
            : toast.tone === 'info'
              ? 'bg-surface-beige border-outline text-on-surface'
              : 'bg-primary text-on-primary border-secondary';

        const iconName =
          toast.tone === 'error'
            ? 'error'
            : toast.tone === 'info'
              ? 'info'
              : 'check_circle';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-md border shadow-lg transition-all duration-surface-enter ${toneStyles}`}
          >
            <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
              {iconName}
            </span>
            <p className="font-body text-body-sm flex-1 leading-snug">{toast.text}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Tutup notifikasi"
              className="opacity-75 hover:opacity-100 shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
};
