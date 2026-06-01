import mongoose from "mongoose";

const componentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: ["Earning", "Deduction"], required: true },
  calculation: { type: String, enum: ["Fixed", "% of Basic"], required: true },
  value: { type: Number, default: 0, min: 0 }
}, { _id: false });

const lockedPeriodSchema = new mongoose.Schema({
  month: { type: Number, required: true, min: 1, max: 12 },
  year: { type: Number, required: true, min: 2000 },
  lockedAt: { type: Date, default: Date.now },
  lockedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
}, { _id: false });

const schema = new mongoose.Schema({
  key: { type: String, unique: true, default: "default" },
  processingDay: { type: Number, default: 28, min: 1, max: 31 },
  disbursementDay: { type: Number, default: 30, min: 1, max: 31 },
  currency: { type: String, enum: ["INR", "USD", "EUR", "GBP"], default: "INR", trim: true, uppercase: true },
  financialYearStartMonth: { type: Number, default: 4, min: 1, max: 12 },
  autoCalculatePF: { type: Boolean, default: true },
  autoCalculateESI: { type: Boolean, default: true },
  autoCalculateTDS: { type: Boolean, default: true },
  professionalTaxByState: { type: Boolean, default: true },
  pfRate: { type: Number, default: 12, min: 0, max: 100 },
  esiRate: { type: Number, default: 3.25, min: 0, max: 100 },
  components: { type: [componentSchema], default: () => [] },
  lockedPeriods: { type: [lockedPeriodSchema], default: () => [] }
}, { timestamps: true });

export default mongoose.model("PayrollSettings", schema);
