import mongoose from "mongoose";

const schema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  month: { type: Number, required: true, min: 1, max: 12 },
  year: { type: Number, required: true, min: 2000 },
  basicSalary: { type: Number, required: true, min: 0 },
  hra: { type: Number, default: 0, min: 0 },
  allowances: { type: Number, default: 0, min: 0 },
  bonus: { type: Number, default: 0, min: 0 },
  deductions: { type: Number, default: 0, min: 0 },
  pfDeduction: { type: Number, default: 0, min: 0 },
  esiDeduction: { type: Number, default: 0, min: 0 },
  professionalTaxDeduction: { type: Number, default: 0, min: 0 },
  attendancePercentage: { type: Number, default: 100, min: 0, max: 100 },
  overtimeHours: { type: Number, default: 0, min: 0 },
  overtimeAmount: { type: Number, default: 0, min: 0 },
  taxDeduction: { type: Number, default: 0, min: 0 },
  leaveDeduction: { type: Number, default: 0, min: 0 },
  netSalary: { type: Number, required: true, min: 0 },
  status: {
    type: String,
    enum: ["pending", "draft", "processed", "approved", "paid"],
    default: "pending"
  },
  notes: { type: String, default: "", trim: true },
  generatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  currency: { type: String, default: "INR", trim: true, uppercase: true },
  attendanceLocked: { type: Boolean, default: false },
  payslipNotificationSent: { type: Boolean, default: false },
  paidAt: { type: Date, default: null }
}, { timestamps: true });

schema.index({ employee: 1, month: 1, year: 1 }, { unique: true });

export default mongoose.model("Payroll", schema);
