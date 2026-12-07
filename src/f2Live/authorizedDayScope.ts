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

/** Existing evaluation fence. A wider server-certified scope needs a separate integration. */
const currentEvaluationScope:DayRange={from:'2026-12-01',through:'2026-12-01'};
export function isCurrentEvaluationDay(day:unknown):boolean{return dayWithinRange(day,currentEvaluationScope);}
