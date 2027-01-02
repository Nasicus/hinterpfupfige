import { useLayoutEffect, useRef } from 'react';

type Props = { title: string; text: string; confirm: string; cancel: string; onConfirm: () => void; onClose: () => void };

export function ConfirmDialog({ title, text, confirm, cancel, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} className="confirmdialog" aria-labelledby="confirmdialog-title" aria-describedby="confirmdialog-text" closedby="any" onClose={onClose}>
      <h2 id="confirmdialog-title">{title}</h2>
      <p id="confirmdialog-text">{text}</p>
      <div className="actions">
        {/* first, so it has the focus: Enter is the harmless answer */}
        <button type="button" className="btn" onClick={handleCancel}>{cancel}</button>
        <button type="button" className="btn danger" onClick={onConfirm}>{confirm}</button>
      </div>
    </dialog>
  );

  // not onClose directly: only a real close gives the focus back
  function handleCancel() {
    ref.current!.close();
  }
}
