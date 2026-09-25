import React from 'react';
import { ConfirmationModal, ConfirmationModalProps } from './ConfirmationModal';

export interface ConfirmDeleteModalProps extends Omit<ConfirmationModalProps, 'variant'> {
  variant?: 'danger' | 'warning' | 'info';
}

/**
 * Re-exports ConfirmationModal as ConfirmDeleteModal for existing consumers,
 * defaulting to variant="danger".
 */
export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = (props) => {
  return <ConfirmationModal variant="danger" {...props} />;
};

export { ConfirmationModal };
export type { ConfirmationModalProps };
