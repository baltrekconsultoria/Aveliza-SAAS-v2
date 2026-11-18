import type { ReactNode } from 'react';

const keyClass = 'min-h-11 touch-manipulation rounded border border-zinc-500 bg-white px-0.5 font-extrabold text-zinc-950 outline-none hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-1';

export const qaNumericTouchConfirmClass = 'min-h-11 touch-manipulation rounded border border-cyan-800 bg-cyan-800 px-2 text-xs font-bold text-white outline-none hover:bg-cyan-900 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50';

export function WarehouseT2QaNumericTouchPad({ label, draft, onDraft, children }: {
  label: string;
  draft: string;
  onDraft: (draft: string) => void;
  children: ReactNode;
}) {
  return <div role="group" aria-label={label} data-qa-touch-pad className="w-full max-w-xs space-y-1.5">
    <div className="grid grid-cols-3 gap-1.5">
      {'1234567890'.split('').map(digit => <button key={digit} type="button" className={keyClass}
        onClick={() => onDraft(draft + digit)}>{digit}</button>)}
      <button type="button" onClick={() => onDraft(draft.slice(0, -1))} className={keyClass + ' text-[11px]'}>Borrar</button>
      <button type="button" onClick={() => onDraft('')} className={keyClass + ' text-[11px]'}>Limpiar</button>
    </div>
    {children}
  </div>;
}
