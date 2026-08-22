import { useState, useCallback } from 'react';
import { ToastContext, type ToastType } from './ToastContext';

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; type: ToastType }[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const colors: Record<ToastType, string> = {
    info: 'border-indigo-500 text-indigo-400',
    success: 'border-green-500 text-green-400',
    error: 'border-red-500 text-red-400',
    warning: 'border-yellow-500 text-yellow-400',
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 right-4 z-50 space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={`border-l-4 ${colors[t.type]} bg-forge-card rounded-lg px-4 py-3 shadow-lg max-w-sm text-sm font-medium animate-[slideIn_0.3s_ease]`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
