/** Original NET-08 target lookup, shared by pointer assignment interfaces. */
export function dispatchTruckTarget(element:Element|null):string|null{
 return element?.closest<HTMLElement>('[data-assignment-truck]')?.dataset.assignmentTruck ?? null;
}
