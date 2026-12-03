import {addMoney, multiplyMoney} from "armonia/src/modules/core/helpers/money";

/**
 * A unit's sale price from its floor's or edifice's rates: (net + shared area) × price per m², plus veranda area ×
 * veranda price per m². The unit's total area is never used: brochure totals are unreliable and some include the
 * veranda, which would charge it twice.
 *
 * Returns null when there is no unit-area rate or no net area (an unread brochure field), so callers keep the
 * current price instead of inventing one.
 */
export function computeUnitPriceFromEdificeRates(args: {
    pricePerMeterSquared: number | null | undefined;
    verandaPricePerMeterSquared?: number | null;
    netArea: number | null | undefined;
    sharedArea: number | null | undefined;
    verandaArea?: number | null;
}): number | null {
    const {pricePerMeterSquared, verandaPricePerMeterSquared, netArea, sharedArea, verandaArea} = args;
    if (typeof pricePerMeterSquared !== "number" || !(typeof netArea === "number" && netArea > 0)) return null;
    const pricedArea = unitPricedArea(netArea, sharedArea);
    const verandaComponent = typeof verandaPricePerMeterSquared === "number" ? multiplyMoney(verandaPricePerMeterSquared, verandaArea || 0) : 0;
    return addMoney(multiplyMoney(pricePerMeterSquared, pricedArea), verandaComponent);
}

/** Net + shared area, the unit's area for pricing and display, at the 2 decimals the brochures carry. */
export function unitPricedArea(netArea: number | null | undefined, sharedArea: number | null | undefined): number {
    return Math.round(((netArea || 0) + (sharedArea || 0)) * 100) / 100;
}
