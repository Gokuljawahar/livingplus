// Kitchen head-count signals shared by the kitchen forecast API and the
// live voice agent ("Inniku night ethana per?"). Pure counting plus a
// rule-of-thumb forecast; the AI-refined forecast stays in the controller.
import { db } from '../db/index.js';
import { cleanVibeAnswers } from '@livingplus/shared';

export const MEALS = ['BREAKFAST', 'LUNCH', 'DINNER'] as const;
export type Meal = (typeof MEALS)[number];
const DAY = 24 * 60 * 60 * 1000;

export interface KitchenSignals {
  date: string;
  weekday: string;
  planResidents: number;
  orders: Record<Meal, number>;
  lateRisers: number;
  dayWorkers: number;
  nightWorkers: number;
  sameWeekdayOrders: number[];
}

export interface MealForecast { plates: number; why: string }
export type KitchenForecast = Record<Meal, MealForecast> & { tip: string };

/** Rule-of-thumb forecast when AI is off. */
export function ruleForecast(signals: KitchenSignals): KitchenForecast {
  const weekend = signals.weekday === 'Saturday' || signals.weekday === 'Sunday';
  const plan = signals.planResidents;
  const breakfast = plan - Math.round(signals.lateRisers * 0.7);
  const lunch = weekend ? plan - Math.round(plan * 0.3) : plan - Math.round(signals.dayWorkers * 0.8);
  const dinner = weekend ? plan - Math.round(plan * 0.2) : plan - Math.round(signals.nightWorkers * 0.5);
  return {
    BREAKFAST: { plates: breakfast + signals.orders.BREAKFAST, why: signals.lateRisers ? `${signals.lateRisers} late risers usually skip it` : 'Everyone on the plan is usually in' },
    LUNCH: { plates: lunch + signals.orders.LUNCH, why: weekend ? 'Weekends: many eat out' : signals.dayWorkers ? `${signals.dayWorkers} are at work or college in the day` : 'Most are in for lunch' },
    DINNER: { plates: dinner + signals.orders.DINNER, why: weekend ? 'Some are out on weekend evenings' : signals.nightWorkers ? `${signals.nightWorkers} work evenings` : 'Dinner is the busiest meal' },
    tip: 'Keep a little extra rice and dal ready for late arrivals.'
  };
}

/** Counts residents on the food plan, booked extra plates and routine signals for one PG and day. */
export async function kitchenSignals(propertyId: string, dateText: string, client: any = db): Promise<KitchenSignals & { optedOut: number }> {
  const date = new Date(`${dateText}T00:00:00.000Z`);
  const weekday = date.toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });
  const [residents, optedOut] = await Promise.all([
    client.pGTenant.findMany({
      where: { propertyId, status: { in: ['ACTIVE', 'NOTICE_PERIOD'] }, foodOptOut: false },
      select: { vibeAnswers: true, bed: { select: { room: { select: { foodIncluded: true, foodCharge: true } } } } }
    }),
    client.pGTenant.count({ where: { propertyId, status: { in: ['ACTIVE', 'NOTICE_PERIOD'] }, foodOptOut: true } })
  ]);
  const onPlan = residents.filter((resident: any) => resident.bed?.room && (resident.bed.room.foodIncluded || (resident.bed.room.foodCharge ?? 0) > 0));
  const habits = onPlan.map((resident: any) => cleanVibeAnswers(resident.vibeAnswers) ?? {});
  const orders = await client.pGServiceOrder.groupBy({
    by: ['slot'], where: { propertyId, type: 'MEAL', forDate: date, status: { not: 'CANCELLED' } }, _sum: { quantity: true }
  });
  const ordered = Object.fromEntries(MEALS.map((meal) => [meal, 0])) as Record<Meal, number>;
  for (const row of orders) if ((MEALS as readonly string[]).includes(row.slot)) ordered[row.slot as Meal] = row._sum.quantity ?? 0;
  const past = await Promise.all([1, 2, 3, 4].map((weeks) => client.pGServiceOrder.count({
    where: { propertyId, type: 'MEAL', forDate: new Date(date.getTime() - weeks * 7 * DAY), status: { not: 'CANCELLED' } }
  })));
  return {
    date: dateText, weekday,
    planResidents: onPlan.length,
    orders: ordered,
    lateRisers: habits.filter((answers: any) => answers.wake === 2).length,
    dayWorkers: habits.filter((answers: any) => answers.schedule === 0).length,
    nightWorkers: habits.filter((answers: any) => answers.schedule === 2).length,
    sameWeekdayOrders: past,
    optedOut
  };
}

/** Plates per meal, never below booked orders and never above everyone eating. */
export function platesPerMeal(signals: KitchenSignals, forecast: KitchenForecast) {
  return MEALS.map((meal) => {
    const cookingForAll = signals.planResidents + signals.orders[meal];
    const plates = Math.max(signals.orders[meal], Math.min(cookingForAll, Math.round(forecast[meal].plates)));
    return { meal, plates, cookingForAll, orders: signals.orders[meal], why: forecast[meal].why.slice(0, 120) };
  });
}
