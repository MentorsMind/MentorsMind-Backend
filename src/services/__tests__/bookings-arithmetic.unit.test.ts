import {
  calculateDurationAmount,
  calculatePercentageAmount,
  toMinorUnits,
} from "../../utils/currency";

describe("Bookings BigInt stroop arithmetic", () => {
  it("computes fractional durations without IEEE-754 drift", () => {
    expect(calculateDurationAmount(100, 45, "XLM")).toBe("75.0000000");
    expect(calculateDurationAmount(60, 20, "XLM")).toBe("20.0000000");
    expect(toMinorUnits(calculateDurationAmount(10, 20, "XLM"), "XLM")).toBe(
      33333333n,
    );
  });

  it("computes refund percentage splits using exact stroop math", () => {
    expect(calculatePercentageAmount("100.0000000", 50, "XLM")).toBe(
      "50.0000000",
    );
    expect(calculatePercentageAmount("100.0000000", 33, "XLM")).toBe(
      "33.0000000",
    );
  });
});
