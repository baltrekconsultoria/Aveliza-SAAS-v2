/** Visibility only: backend grants must be checked independently for every read or write. */
export type View='t1'|'sales'|'assignment'|'sheet'|'dispatch'|'weighing'|'stock'|'purchases'|'grid';
export function visibilityFor(role:string){
 const t1=['net09_viewer','administrator','t1_programmer'].includes(role);
 const sales=['net09_viewer','administrator','buyer'].includes(role);
 const operations=['net09_viewer','administrator'].includes(role);
 const allowed:View[]=[...(t1?['t1' as const]:[]),...(sales?['sales' as const]:[]),...(operations?['assignment' as const,'sheet' as const,'dispatch' as const,'weighing' as const,'stock' as const,'purchases' as const,'grid' as const]:[])];
 const primary:View[]=operations?['purchases','grid','dispatch','weighing']:allowed;
 return {t1,sales,operations,allowed,primary,secondary:operations?allowed.filter(id=>!primary.includes(id)):[]};
}
