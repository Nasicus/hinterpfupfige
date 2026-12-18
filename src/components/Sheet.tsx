import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { useT } from '../i18n';

const DRAG_PX = 6; // less is a tap on the handle
const SWITCH_PX = 40; // a shorter drag snaps back: the handle sits right on the main button

// Phones: a bottom sheet that shows `peek` and, pulled up, the rest. `onPeekResize` gets the collapsed height without the bottom padding.
export function Sheet({ peek, children, open, onOpenChange, onPeekResize }: {
  peek: ReactNode;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPeekResize: (px: number) => void;
}) {
  const t = useT();
  const sheetRef = useRef<HTMLElement>(null);
  const peekRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; h: number; dy: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const touched = useRef(false);

  useEffect(() => {
    const el = peekRef.current!;
    const resize = new ResizeObserver(() => onPeekResize(el.offsetTop + el.offsetHeight));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  // collapsed, the sheet shows its top: scrolled down, it would show the middle
  useEffect(() => {
    if (!open) sheetRef.current!.scrollTop = 0;
  }, [open]);

  return (
    <aside ref={sheetRef} className={'sheet' + (open ? ' open' : '')}>
      <button type="button" className="handle" aria-label={t.showMore} aria-expanded={open}
        onClick={handleClick} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} />
      <div ref={peekRef} className="peek" aria-live="polite">{peek}</div>
      <div className="more" inert={!open}>{children}</div>
    </aside>
  );

  // a touch tap only closes: one meant for the button just below kept opening the sheet
  function handleClick() {
    if (!dragged.current && (open || !touched.current)) onOpenChange(!open);
    touched.current = false; // a later keyboard click has no pointerdown to reset it
  }

  function handlePointerDown(e: PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragged.current = false; // not every drag ends in a click that would reset it
    touched.current = e.pointerType === 'touch' && (e.width > 0 || e.height > 0); // VoiceOver's double-tap is a 0×0 touch
    drag.current = { y: e.clientY, h: sheetRef.current!.offsetHeight, dy: 0, moved: false };
  }

  function handlePointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    d.dy = e.clientY - d.y;
    d.moved ||= Math.abs(d.dy) >= DRAG_PX;
    if (!d.moved) return;
    const sheet = sheetRef.current!;
    sheet.style.transition = 'none';
    sheet.style.maxHeight = `${Math.max(0, d.h - d.dy)}px`;
  }

  function handlePointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    dragged.current = true;
    const sheet = sheetRef.current!;
    sheet.style.transition = '';
    sheet.style.maxHeight = '';
    onOpenChange(open ? d.dy < SWITCH_PX : d.dy <= -SWITCH_PX);
  }
}
