import PayrollSettings from "../models/PayrollSettings.js";
import { getCurrentBusinessMonth } from "../utils/timezone.js";

export const DEFAULT_PAYROLL_SETTINGS = {
  key: "default",
  processingDay: 28,
  disbursementDay: 30,
  currency: "INR",
  financialYearStartMonth: 4,
  autoCalculatePF: true,
  autoCalculateESI: true,
  autoCalculateTDS: true,
  professionalTaxByState: true,
  pfRate: 12,
  esiRate: 3.25,
  components: [
    { name: "Basic", type: "Earning", calculation: "Fixed", value: 0 },
    { name: "HRA", type: "Earning", calculation: "% of Basic", value: 40 },
    { name: "Special Allowance", type: "Earning", calculation: "Fixed", value: 0 },
    { name: "PF", type: "Deduction", calculation: "% of Basic", value: 12 },
    { name: "ESI", type: "Deduction", calculation: "% of Basic", value: 3.25 },
    { name: "TDS", type: "Deduction", calculation: "Fixed", value: 0 },
    { name: "Professional Tax", type: "Deduction", calculation: "Fixed", value: 200 }
  ],
  lockedPeriods: []
};

export const getPayrollSettings = async () => PayrollSettings.findOneAndUpdate(
  { key: "default" },
  { $setOnInsert: DEFAULT_PAYROLL_SETTINGS },
  { new: true, upsert: true, runValidators: true }
);

export const isPayrollPeriodLocked = async (value = new Date()) => {
  // Payroll periods follow the Indian business calendar even when Render runs in UTC.
  const { month, year } = getCurrentBusinessMonth(value);
  const settings = await getPayrollSettings();
  return settings.lockedPeriods.some((period) => period.month === month && period.year === year);
};

export const lockPayrollPeriod = async ({ month, year, lockedBy }) => {
  const settings = await getPayrollSettings();
  const exists = settings.lockedPeriods.some((period) => period.month === month && period.year === year);

  if (!exists) {
    settings.lockedPeriods.push({ month, year, lockedBy, lockedAt: new Date() });
    await settings.save();
  }

  return settings;
};
