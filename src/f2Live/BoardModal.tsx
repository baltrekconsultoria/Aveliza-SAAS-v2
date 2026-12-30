import {useId,useLayoutEffect,useRef,type ReactNode} from 'react';

/**
 * PES-F2-UX-01: ventana modal de la estación de pesaje.
 * El <dialog> nativo queda sobre el modo trabajo, deja inerte el fondo y retiene el foco.
 */
export function BoardModal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null),heading=useId();
 useLayoutEffect(()=>{
  const dialog=ref.current!;
  if(dialog.open)return;
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  // Cerrar antes de retirarlo devuelve el foco al botón que la abrió.
  return ()=>{if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');};
 },[]);
 return <dialog ref={ref} aria-labelledby={heading} data-f2-board-modal
  onCancel={e=>{e.preventDefault();onClose();}}
  onKeyDownCapture={e=>{if(e.key==='Escape'&&ref.current?.querySelector('[data-f2-touch-keyboard]'))e.preventDefault();}}
  className="f2-light mx-auto mb-auto mt-4 max-h-[calc(100dvh-2rem)] w-[min(56rem,calc(100vw-2rem))] overflow-auto rounded-lg border-4 border-blue-700 bg-white p-0 text-sm text-zinc-950 shadow-2xl backdrop:bg-black/50">
  <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-zinc-300 bg-white p-2">
   <h2 id={heading} className="flex-1 text-base font-bold">{title}</h2>
   <button type="button" className="min-h-11 rounded border border-zinc-500 bg-white px-4 text-sm font-semibold text-zinc-950" onClick={onClose}>Cerrar</button>
  </div>
  <div className="p-2">{children}</div>
 </dialog>;
}
