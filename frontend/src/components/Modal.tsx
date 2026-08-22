import { X } from 'lucide-react';

export function Modal({ title, children, footer, onClose }: {
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 flex items-center justify-center" onClick={onClose}>
      <div
        className="bg-forge-card border border-forge-border rounded-2xl max-w-3xl w-[90vw] max-h-[90vh] overflow-y-auto p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="text-forge-muted hover:text-forge-text transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>
        <div>{children}</div>
        {footer && <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-forge-border">{footer}</div>}
      </div>
    </div>
  );
}
