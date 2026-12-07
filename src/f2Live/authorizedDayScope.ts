import {isOperationalDate} from './operationalDay';

/** Pure date comparison only: caller-provided ranges never grant data access. */
export type DayRange={from:string;through:string};
export function dayWithinRange(day:unknown,range:DayRange):boolean {
 return isOperationalDate(day)&&isOperationalDate(range.from)&&isOperationalDate(range.through)&&range.from<=range.through&&day>=range.from&&day<=range.through;
}

/** Existing evaluation fence. A wider server-certified scope needs a separate integration. */
const currentEvaluationScope:DayRange={from:'2026-12-01',through:'2026-12-01'};
export function isCurrentEvaluationDay(day:unknown):boolean{return dayWithinRange(day,currentEvaluationScope);}
