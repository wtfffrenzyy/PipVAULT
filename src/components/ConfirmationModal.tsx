import React, { useEffect, useCallback } from 'react';
import { AlertTriangle, Trash2, Info, X, Loader2 } from 'lucide-react';

export interface ConfirmationModalProps {
  isOpen: boolean;
  title?: string;
  description?: string | React.ReactNode;
  itemName?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  icon?: React.ReactNode;
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Reusable ConfirmationModal component for destructive and critical user actions.
 * Provides accessible keyboard handling (Escape to close), backdrop click dismissal,
 * customizable variants (danger, warning, info), and loading state support.
 */
export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title = 'Confirm Action',
  description = 'Are you sure you want to proceed? This action cannot be undone.',
  itemName,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  icon,
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  // Handle ESC key press
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel();
      }
    },
    [isLoading, onCancel]
  );

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleKeyDown]);

  if (!isOpen) return null;

  // Variant-specific styling and icons
  const variantStyles = {
    danger: {
      iconBg: 'bg-[rgba(239,68,68,0.15)]',
      iconBorder: 'border-[rgba(239,68,68,0.25)]',
      iconColor: 'text-[#ef4444]',
      confirmButton: 'bg-[#ef4444] hover:bg-[#dc2626] text-white focus:ring-[#ef4444]/40',
      itemBadge: 'text-[#ef4444] bg-[rgba(239,68,68,0.08)] border-[rgba(239,68,68,0.2)]',
      defaultIcon: <Trash2 className="w-5 h-5" />,
    },
    warning: {
      iconBg: 'bg-[rgba(245,158,11,0.15)]',
      iconBorder: 'border-[rgba(245,158,11,0.25)]',
      iconColor: 'text-[#f59e0b]',
      confirmButton: 'bg-[#f59e0b] hover:bg-[#d97706] text-black font-bold focus:ring-[#f59e0b]/40',
      itemBadge: 'text-[#f59e0b] bg-[rgba(245,158,11,0.08)] border-[rgba(245,158,11,0.2)]',
      defaultIcon: <AlertTriangle className="w-5 h-5" />,
    },
    info: {
      iconBg: 'bg-[rgba(59,130,246,0.15)]',
      iconBorder: 'border-[rgba(59,130,246,0.25)]',
      iconColor: 'text-[#3b82f6]',
      confirmButton: 'bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-semibold focus:ring-white/40',
      itemBadge: 'text-white bg-[rgba(255,255,255,0.06)] border-[rgba(255,255,255,0.12)]',
      defaultIcon: <Info className="w-5 h-5" />,
    },
  }[variant];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in font-sans"
      onClick={isLoading ? undefined : onCancel}
    >
      <div
        className="w-full max-w-md bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-2xl shadow-2xl overflow-hidden transform transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[rgba(255,255,255,0.08)] flex items-start gap-3.5 bg-[#131315]">
          <div
            className={`w-10 h-10 rounded-xl ${variantStyles.iconBg} border ${variantStyles.iconBorder} ${variantStyles.iconColor} flex items-center justify-center flex-shrink-0`}
          >
            {icon || variantStyles.defaultIcon}
          </div>
          <div className="flex-1 min-w-0">
            <h3 id="confirmation-modal-title" className="text-base font-bold text-white leading-snug">
              {title}
            </h3>
            {itemName && (
              <div
                className={`mt-1 inline-block max-w-full text-xs font-semibold px-2 py-0.5 rounded-md border truncate ${variantStyles.itemBadge}`}
              >
                {itemName}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            aria-label="Close dialog"
            className="p-1.5 text-[#9ca3af] hover:text-white rounded-lg hover:bg-[#1f1f23] transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 text-xs text-[#9ca3af] leading-relaxed">
          {description}
        </div>

        {/* Actions Footer */}
        <div className="p-3.5 sm:p-4 bg-[#131315] border-t border-[rgba(255,255,255,0.08)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#1f1f23] hover:bg-[#26262b] text-[#f5f5f5] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${variantStyles.confirmButton}`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                {variant === 'danger' && <Trash2 className="w-3.5 h-3.5" />}
                <span>{confirmText}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
