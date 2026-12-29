import {useRef,useState} from 'react';
import type {PointerEvent} from 'react';
import type {DispatchQaDropPosition} from './warehouseT2DispatchSheetModel';

export type DispatchPointerDrag = {kind:'zone'|'row';id:string;zoneId?:string;targetId?:string;position?:DispatchQaDropPosition;pointerId:number};

/** Shared pointer handling for the NET-08 sheet and connected session views. */
export function useDispatchSheetPointerReorder(enabled:boolean,onDrop:(drag:DispatchPointerDrag)=>void){
 const [drag,setDrag]=useState<DispatchPointerDrag|null>(null),ref=useRef<DispatchPointerDrag|null>(null);
 function update(next:DispatchPointerDrag|null){ref.current=next;setDrag(next);}
 function begin(event:PointerEvent<HTMLButtonElement>,next:DispatchPointerDrag){if(!enabled||event.pointerType==='mouse'&&event.button!==0)return;event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);update({...next,pointerId:event.pointerId});}
 function move(event:PointerEvent<HTMLButtonElement>){const current=ref.current;if(!current||current.pointerId!==event.pointerId)return;const target=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-dispatch-drag-kind]');const id=target?.dataset.dispatchDragId;if(!target||target.dataset.dispatchDragKind!==current.kind||!id||id===current.id||current.kind==='row'&&target.dataset.dispatchZoneId!==current.zoneId){if(current.targetId)update({...current,targetId:undefined,position:undefined});return;}const rect=target.getBoundingClientRect(),position=event.clientY<rect.top+rect.height/2?'before':'after';if(current.targetId!==id||current.position!==position)update({...current,targetId:id,position});}
 function finish(event:PointerEvent<HTMLButtonElement>,cancelled=false){const current=ref.current;if(!current||current.pointerId!==event.pointerId)return;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);update(null);if(!cancelled&&enabled&&current.targetId&&current.position)onDrop(current);}
 return {drag,dragHandlers:(next:DispatchPointerDrag)=>({onPointerDown:(event:PointerEvent<HTMLButtonElement>)=>begin(event,next),onPointerMove:move,onPointerUp:(event:PointerEvent<HTMLButtonElement>)=>finish(event),onPointerCancel:(event:PointerEvent<HTMLButtonElement>)=>finish(event,true)})};
}
