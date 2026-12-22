/**
 * AVZ-INT-02 · módulos de despacho habilitados para la sede.
 * Todavía no existe contrato de lectura (ver docs/AVZ-INT-02-solicitud-modulos.md): devuelve `null` y el operador escribe el código,
 * que el servidor valida. Cuando exista, este es el único punto a conectar. No se listan ni se suponen módulos.
 */
export function useTicketModules():readonly string[]|null{return null;}
