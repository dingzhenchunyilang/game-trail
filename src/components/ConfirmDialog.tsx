import { motion, useIsPresent } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useKeyLayer } from '../lib/keys';
import { IconTrash, IconWarning } from './icons';

interface ConfirmDialogProps {
  title: string;
  message?: ReactNode;
  confirmText: string;
  cancelText?: string;
  tone?: 'danger' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
}

/** 确认对话框：Enter 确认，Esc 取消；放在 AnimatePresence 里使用 */
export function ConfirmDialog({
  title,
  message,
  confirmText,
  cancelText = '取消',
  tone = 'default',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isPresent = useIsPresent();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // 危险操作默认聚焦「取消」，避免顺手按回车就删掉了
  useEffect(() => {
    (tone === 'danger' ? cancelRef : confirmRef).current?.focus();
  }, [tone]);

  useKeyLayer((event) => {
    if (event.key === 'Escape') onCancel();
    // 焦点在按钮上时交给按钮自己处理，免得在「取消」上按回车却执行了确认
    else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) onConfirm();
    else return;
    event.preventDefault();
  }, isPresent);

  return (
    <div className="dialog-layer" role="alertdialog" aria-modal="true" aria-label={title}>
      <motion.div
        className="dialog-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={onCancel}
      />
      <motion.div
        className={`dialog${tone === 'danger' ? ' is-danger' : ''}`}
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6, transition: { duration: 0.14 } }}
        transition={{ type: 'spring', stiffness: 480, damping: 32 }}
      >
        <div className="dialog-icon">{tone === 'danger' ? <IconTrash size={20} /> : <IconWarning size={20} />}</div>
        <h3 className="dialog-title">{title}</h3>
        {message && <div className="dialog-message">{message}</div>}
        <div className="dialog-actions">
          <button ref={cancelRef} className="btn btn-ghost" onClick={onCancel}>
            {cancelText}
          </button>
          <button
            ref={confirmRef}
            className={`btn ${tone === 'danger' ? 'btn-danger-solid' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
