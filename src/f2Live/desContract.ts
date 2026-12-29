/**
 * AVZ-INT-01 · contratos candidatos DES-02A (docs/AVZ-DES-02A-contrato.md, `005e999`).
 * Los RPC no están instalados ni certificados: todo queda detrás de `VITE_F2_DES_ACTIONS`, apagado por defecto.
 */
export const desActionsEnabled=()=>import.meta.env.VITE_F2_DES_ACTIONS==='true'&&import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true'&&import.meta.env.VITE_F2_T2_MASTERS==='true';

export type DesRpc='f2_eval_close_load'|'f2_eval_emit_ticket'|'f2_eval_authorize_departure'|'f2_eval_adjust_load'|'f2_eval_additional_weighing';
/** `args` son los parámetros propios del RPC; `p_day`, `p_expected` y `p_request` los pone el canal de persistencia. */
export type DesCommand={id:number;rpc:DesRpc;args:Record<string,unknown>};
export type DesResult={id:number;rpc:DesRpc;state:'ok'|'rejected'|'uncertain';message:string};
export type ExcessSource={id:string;originRef:string;originId:string|null;available:number;version:number};

const success:Record<DesRpc,string>={f2_eval_close_load:'Carga cerrada en el servidor.',f2_eval_emit_ticket:'Ticket emitido por el servidor.',f2_eval_authorize_departure:'Salida autorizada en el servidor.',f2_eval_adjust_load:'Ajuste de carga registrado en el servidor.',f2_eval_additional_weighing:'Pesada guardada, acreditada y reservada en el pedido adicional.'};
export const desSuccess=(rpc:DesRpc,replayed:boolean)=>success[rpc]+(replayed?' (ya estaba registrada; no se duplicó)':'');

const reasons:Record<string,string>={
 EVAL_REVISION_CONFLICT:'La revisión cambió en el servidor. Consulte o recupere la última versión antes de repetir.',
 DES_TICKET_SOURCE_UNCOVERED:'Hay pesadas de la lista sin cobertura acreditada: no se emite el ticket.',
 DES_LIST_NOT_CLOSED:'La lista no está cerrada: ciérrela antes de emitir.',
 DES_EXIT_TICKET_NOT_CLOSED:'Salida no autorizada: un ticket no acredita una lista cerrada.',
 DES_BINDINGS_DENIED:'Su usuario no puede consultar la cobertura en esta jornada y sede.',
 DES_SOURCE_COMMITTED:'La fuente tiene saldo comprometido con otros pedidos.',
 DES_CLOSE_DENIED:'Su usuario no puede cerrar cargas en esta jornada y sede.',
 DES_CLOSE_INVALID:'Cierre incompleto: revise camión y chofer.',
 DES_CLOSE_NOT_CONFIRMED:'El camión no tiene una confirmación previa guardada.',
 DES_ALREADY_CLOSED:'La carga de este camión ya está cerrada.',
 DES_VEHICLE_REQUIRED:'El camión no tiene un vehículo T2 asociado.',
 DES_VEHICLE_UNAVAILABLE:'El vehículo T2 no está activo o disponible en la sede.',
 DES_DRIVER_UNAVAILABLE:'El chofer T2 no está activo o disponible en la sede.',
 DES_CAPTURE_REQUIRED:'El camión no tiene pesadas vigentes.',
 DES_DIFFERENCE_REASON_REQUIRED:'Falta el motivo de al menos una diferencia entre lo asignado y lo cargado.',
 DES_REASONS_INVALID:'Los motivos de diferencia no son válidos.',
 DES_CLOSE_REQUEST_CONFLICT:'La solicitud de cierre se reutilizó con otros datos.',
 DES_ACTION_DENIED:'Su usuario no puede emitir tickets en esta jornada y sede.',
 DES_ACTION_INVALID:'Solicitud incompleta: revise la lista y el módulo.',
 DES_TICKET_LIST_UNKNOWN:'La lista no está guardada en la revisión vigente.',
 DES_TICKET_ALREADY_ISSUED:'Esta lista ya tiene ticket emitido.',
 DES_TICKET_CAPTURE_INVALID:'La lista contiene pesadas anuladas o de un camión sin confirmar.',
 DES_TICKET_CAPTURE_UNRECOGNIZED:'Una pesada de la lista no tiene confirmación reconocida anterior.',
 DES_TICKET_MIXED_LOADS:'La lista mezcla pesadas de varios camiones: emita un ticket por carga.',
 DES_TICKET_SITE_CODE_MISMATCH:'El código de sede del módulo no coincide con el maestro.',
 DES_ACTION_DUPLICATE:'El registro ya existe.',
 DES_MODULE_DENIED:'Su usuario no puede consultar los módulos de esta jornada y sede.',
 DES_EXIT_TICKET_REQUIRED:'Salida no autorizada: hay producto cargado sin ticket emitido.',
 DES_ORDINARY_DENIED:'Su usuario no puede vincular fuentes en esta jornada y sede.',
 DES_ORDINARY_INVALID:'Solicitud de vinculación incompleta.',
 DES_ORDINARY_CAPTURE_INVALID:'La pesada no admite vinculación: anulada, sin confirmar o ya despachada.',
 DES_ORDINARY_SOURCE_INVALID:'La fuente no corresponde a esta pesada.',
 DES_ORDINARY_QUANTITY_INVALID:'La pesada no tiene cantidad ordinaria que vincular.',
 DES_ORDINARY_BINDING_CONFLICT:'La pesada ya está vinculada con otra fuente o cantidad.',
 DES_ORDINARY_UNAVAILABLE:'La fuente no tiene disponibilidad suficiente. La pesada se conserva.',
 DES_ORDINARY_RESERVATION_REQUIRED:'Salida no autorizada: hay cantidad ordinaria sin cobertura acreditada.',
 DES_ORDINARY_RESERVATION_INVALID:'Salida no autorizada: la reserva ordinaria no es válida.',
 DES_ORDINARY_RELEASE_INVALID:'No se pudo liberar la reserva de la pesada anulada.',
 DES_TICKET_MODULE_UNAVAILABLE:'El módulo no está configurado o habilitado para la sede.',
 DES_TICKET_SOURCE_CONFLICT:'La lista ya tiene número en otro módulo.',
 DES_TICKET_REQUEST_CONFLICT:'La solicitud de ticket se reutilizó con otros datos.',
 DES_TICKET_INVALID:'Solicitud de ticket no válida.',
 DES_EXCESS_DENIED:'Sin autorización para consultar fuentes adicionales.',
 FUN02_DENIED:'Su usuario no tiene habilitación vigente de pesador para ajustar la carga en esta jornada y sede.',
 FUN02_INVALID:'Ajuste incompleto: indique el objetivo y un motivo de hasta 500 caracteres.',
 FUN02_BELOW_CAPTURED:'El objetivo no puede ser menor que lo ya pesado.',
 FUN02_LOAD_FROZEN:'La carga ya tiene ticket, cierre o salida: no admite nuevos ajustes.',
 FUN02_ASSIGNMENT_INVALID:'La asignación no pertenece a un camión confirmado y guardado.',
 FUN02_COVERAGE_INVALID:'Una pesada de la línea tiene una reserva que no coincide con sus jabas; revise la cobertura.',
 FUN02_REQUEST_CONFLICT:'La solicitud de ajuste se reutilizó con otros datos.',
 DES_ACTION_REQUEST_CONFLICT:'La solicitud se reutilizó con otros datos.',
 FUN06_NO_AVAILABILITY:'Sin disponibilidad acreditada suficiente para ese producto: no se guardó la pesada.',
 FUN06_CUSTOMER_UNVERIFIED:'La verificación del cliente venció o no existe: búsquelo y selecciónelo de nuevo.',
 FUN06_TRUCK_NOT_OPEN:'El camión no está confirmado y abierto: no admite pedidos adicionales.',
 FUN06_ORDER_UNKNOWN:'El pedido adicional no corresponde a este camión y jornada.',
 FUN06_DENIED:'Su usuario no puede registrar pedidos adicionales en esta jornada y sede.',
 FUN06_INVALID:'Pesada incompleta: revise producto, envase, jabas y peso.',
 FUN06_REQUEST_CONFLICT:'La solicitud se reutilizó con otros datos.',
 DES_EXIT_DENIED:'Su usuario no tiene habilitación vigente para autorizar salidas.',
 DES_EXIT_CLOSURE_REQUIRED:'La salida exige la carga cerrada con chofer T2 en esta sede.',
 DES_EXIT_ALREADY_AUTHORIZED:'La salida de este camión ya está autorizada.',
 DES_CONSUMPTION_SOURCE_REQUIRED:'Salida no autorizada: hay cantidad ordinaria sin fuente de disponibilidad vinculada.',
 DES_CONSUMPTION_UNAVAILABLE:'Salida no autorizada: la disponibilidad ordinaria no alcanza.',
 DES_CONSUMPTION_BALANCE_INVALID:'Salida no autorizada: el saldo reservado del excedente no alcanza.',
 DES_CONSUMPTION_CLAIM_INVALID:'Salida no autorizada: la reserva del excedente no coincide con la pesada.',
 DES_CONSUMPTION_SOURCE_INVALID:'Salida no autorizada: la fuente de disponibilidad no es válida.',
 DES_CONSUMPTION_CAPTURE_INVALID:'Salida no autorizada: una pesada de la carga no es válida.',
 DES_CONSUMPTION_CLOSURE_INVALID:'Salida no autorizada: el cierre de la carga no es válido.',
};
/** El código del servidor se muestra siempre: si no está en la lista, no se interpreta. */
export const desRejection=(code:string)=>(reasons[code]??'El servidor rechazó la acción.')+(code?' ['+code+']':'');

/** Rechazos del guardado de evaluación propios de DES-02A. */
export const desSaveRejection:Record<string,string>={
 FUN06_ADDITIONAL_ONLY:'No se guardó: las pesadas de un pedido adicional solo se registran desde «Pedido adicional». [FUN06_ADDITIONAL_ONLY]',
 DES_SOURCE_COMMITTED:'No se guardó: la fuente del exceso tiene saldo comprometido con otros pedidos. [DES_SOURCE_COMMITTED]',
 DES_LIST_NOT_CLOSED:'No se guardó: una lista nueva debe quedar cerrada con fecha. [DES_LIST_NOT_CLOSED]',
 DES_EXCESS_AVAILABILITY_UNVERIFIED:'No se guardó: la fuente del exceso no tiene disponibilidad suficiente. Sus pesadas siguen en pantalla; anule la pesada en exceso o elija otra fuente. [DES_EXCESS_AVAILABILITY_UNVERIFIED]',
 DES_EXCESS_REASON_INVALID:'No se guardó: el motivo del exceso no es válido. [DES_EXCESS_REASON_INVALID]',
 DES_CLOSED_LOAD_IMMUTABLE:'No se guardó: una carga cerrada no admite cambios en sus pesadas. [DES_CLOSED_LOAD_IMMUTABLE]',
 DES_CONSUMED_CAPTURE_IMMUTABLE:'No se guardó: una pesada ya consumida por una salida no se puede anular ni quitar. [DES_CONSUMED_CAPTURE_IMMUTABLE]',
 DES_ORDINARY_RELEASE_INVALID:'No se guardó: no se pudo liberar la reserva de la pesada anulada. [DES_ORDINARY_RELEASE_INVALID]',
 DES_UNITS_SOURCE_REQUIRED:'No se guardó: falta la procedencia de las aves de una pesada. [DES_UNITS_SOURCE_REQUIRED]',
 DES_CLOSE_RPC_REQUIRED:'No se guardó: el cierre de carga solo lo registra el servidor. [DES_CLOSE_RPC_REQUIRED]',
 DES_ACTION_RPC_REQUIRED:'No se guardó: tickets y autorizaciones solo los registra el servidor. [DES_ACTION_RPC_REQUIRED]',
 DES_ACTION_IMMUTABLE:'No se guardó: un ticket o autorización emitidos no se pueden modificar. [DES_ACTION_IMMUTABLE]',
};
