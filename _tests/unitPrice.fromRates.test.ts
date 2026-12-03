import {describe, expect, it} from "vitest";
import {computeUnitPriceFromEdificeRates, unitPricedArea} from "@propertyManagement/utilities/unit/computeUnitPriceFromEdificeRates";

describe("unit price from sale rates: (net + shared) × rate + veranda × veranda rate", () => {
    it("prices net + shared at the unit rate and the veranda at its own rate", () => {
        // Split A-02 Floor 16: the brochure total (239.32) also held the veranda, which used to be charged twice.
        expect(computeUnitPriceFromEdificeRates({
            pricePerMeterSquared: 3200, verandaPricePerMeterSquared: 1600, netArea: 136.85, sharedArea: 34.21, verandaArea: 68.26,
        })).toBe(656608);
    });

    it("rounds to cents once, without float noise", () => {
        // 147.55 × 3200 is 472160.00000000006 in float math.
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: 3200, netArea: 118.04, sharedArea: 29.51})).toBe(472160);
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: 3333.33, netArea: 10.01, sharedArea: 0})).toBe(33366.63);
    });

    it("charges nothing for the veranda when there is no veranda rate or area", () => {
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: 1000, netArea: 80, sharedArea: 10, verandaArea: 5})).toBe(90000);
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: 1000, verandaPricePerMeterSquared: 500, netArea: 80, sharedArea: 10, verandaArea: null})).toBe(90000);
    });

    it("treats a missing shared area as 0", () => {
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: 1000, netArea: 80, sharedArea: undefined})).toBe(80000);
    });

    it("prices nothing without a unit rate or a net area, so the current price is kept", () => {
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: null, netArea: 80, sharedArea: 10})).toBeNull();
        // Dyeus A-19: the brochure reading missed the net area; the price must not fall to the shared area alone.
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: 3800, netArea: 0, sharedArea: 20.95})).toBeNull();
        expect(computeUnitPriceFromEdificeRates({pricePerMeterSquared: 3800, netArea: undefined, sharedArea: 20.95})).toBeNull();
    });

    it("gives the unit area as net + shared at 2 decimals", () => {
        expect(unitPricedArea(121.1, 30.28)).toBe(151.38);
        expect(unitPricedArea(341.5, 0.28)).toBe(341.78);
        expect(unitPricedArea(undefined, null)).toBe(0);
    });
});
