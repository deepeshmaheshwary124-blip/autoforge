import { createContext, useContext } from 'react';

export type ToastType = 'info' | 'success' | 'error' | 'warning';

export interface ToastCtx {
  showToast: (message: string, type?: ToastType) => void;
}

export const ToastContext = createContext<ToastCtx>({ showToast: () => {} });
export const useToast = () => useContext(ToastContext);
