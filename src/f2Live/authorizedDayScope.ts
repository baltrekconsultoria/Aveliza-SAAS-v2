import {isOperationalDate} from './operationalDay';

/** Pure date comparison only: caller-provided ranges never grant data access. */
export type DayRange={from:string;through:string};
export function isDayRange(value:unknown):value is DayRange {
 if(!value||typeof value!=='object')return false;
 const candidate=value as Record<string,unknown>;
 return isOperationalDate(candidate.from)&&isOperationalDate(candidate.through)&&candidate.from<=candidate.through;
}
export function dayWithinRange(day:unknown,range:unknown):boolean {
 return isOperationalDate(day)&&isDayRange(range)&&day>=range.from&&day<=range.through;
}
/** Comparison for future independently certified source ranges; null means unavailable, never authorization. */
export function intersectDayRanges(first:unknown,second:unknown):DayRange|null {
 if(!isDayRange(first)||!isDayRange(second))return null;
 const from=first.from>second.from?first.from:second.from,through=first.through<second.through?first.through:second.through;
 return from<=through?{from,through}:null;
}

/** Days the server enables for this person (f2_eval_days). The screen only mirrors them; the server still decides. */
const evaluationDay='2026-12-01';
let enabledDays:readonly string[]=[evaluationDay];
/** null restores the default. Anything that is not a list of dates is ignored. */
export function setEnabledDays(days:unknown):void{
 if(days===null)enabledDays=[evaluationDay];
 else if(Array.isArray(days)&&days.every(isOperationalDate))enabledDays=[...days] as string[];
}
export function isCurrentEvaluationDay(day:unknown):boolean{return isOperationalDate(day)&&enabledDays.includes(day);}
export function enabledDaysLabel():string{return enabledDays.map(d=>d.split('-').reverse().join('/')).join(', ')||'ninguna';}
