import mongoose from "mongoose";

const leaveBalanceSchema = new mongoose.Schema({
  paid: { type: Number, default: 0 },
  sick: { type: Number, default: 0 },
  casual: { type: Number, default: 0 }
}, { _id: false });

const leaveAccrualSchema = new mongoose.Schema({
  lastAccruedMonth: { type: String, default: "", trim: true },
  initializedAt: { type: Date, default: null }
}, { _id: false });

const faceProfileSchema = new mongoose.Schema({
  embedding: [{ type: Number }],
  model: { type: String, default: "face-api.js" },
  enrolledAt: { type: Date, default: null },
  updatedAt: { type: Date, default: null }
}, { _id: false });

const webAuthnCredentialSchema = new mongoose.Schema({
  credentialId: { type: String, required: true },
  publicKey: { type: Buffer, required: true },
  counter: { type: Number, default: 0 },
  deviceType: { type: String, default: "" },
  backedUp: { type: Boolean, default: false },
  transports: [{ type: String }],
  registeredAt: { type: Date, default: Date.now },
  lastUsedAt: { type: Date, default: null }
}, { _id: false });

const emergencyContactSchema = new mongoose.Schema({
  name: { type: String, default: "", trim: true },
  relation: { type: String, default: "", trim: true },
  phone: { type: String, default: "", trim: true }
}, { _id: false });

const payrollDetailsSchema = new mongoose.Schema({
  basicSalary: { type: Number, default: 0 },
  hra: { type: Number, default: 0 },
  specialAllowance: { type: Number, default: 0 },
  pfContribution: { type: Number, default: 12 },
  bankName: { type: String, default: "", trim: true },
  bankAccount: { type: String, default: "", trim: true },
  pan: { type: String, default: "", trim: true },
  status: { type: String, enum: ["Active", "On Hold", "Exited"], default: "Active" }
}, { _id: false });

const schema = new mongoose.Schema({
  employeeId: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    default: () => {
  const year = new Date().getFullYear();
  return `CM-${year}-${Date.now().toString().slice(-4)}`;
}
  },
  name: { type: String, required: true, trim: true },
  email: { type: String, unique: true, required: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["admin", "employee"], default: "employee" },
  designation: { type: String, default: "", trim: true },
  gender: { type: String, default: "", trim: true },
  projectId: { type: String, default: "", trim: true },
  department: { type: String, default: "" },
  salary: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
  phone: { type: String, default: "", trim: true },
  dateOfJoining: { type: Date, default: null },
  dateOfBirth: { type: Date, default: null },
  skills: [{ type: String, trim: true }],
  projectsWorkedOn: [{ type: String, trim: true }],
  bloodGroup: { type: String, default: "", trim: true },
  permanentAddress: { type: String, default: "", trim: true },
  currentAddress: { type: String, default: "", trim: true },
  city: { type: String, default: "", trim: true },
  state: { type: String, default: "", trim: true },
  country: { type: String, default: "", trim: true },
  postalCode: { type: String, default: "", trim: true },
  motherName: { type: String, default: "", trim: true },
  fatherName: { type: String, default: "", trim: true },
  siblings: { type: String, default: "", trim: true },
  familyInsuranceDetails: { type: String, default: "", trim: true },
  experience: { type: String, default: "", trim: true },
  projectHistory: { type: String, default: "", trim: true },
  shiftDetails: { type: String, default: "", trim: true },
  performanceSummary: { type: String, default: "", trim: true },
  emergencyContact: { type: emergencyContactSchema, default: () => ({}) },
  appreciation: { type: String, default: "", trim: true },
  leaveBalance: { type: leaveBalanceSchema, default: () => ({}) },
  leaveAccrual: { type: leaveAccrualSchema, default: () => ({}) },
  faceProfile: { type: faceProfileSchema, default: () => ({}) },
  webAuthnCredentials: [webAuthnCredentialSchema],
  webAuthnChallenge: { type: String, default: "" },
  profileImage: { type: String, default: null }, // Path to profile image
  payrollDetails: { type: payrollDetailsSchema, default: () => ({}) },
  refreshTokenHash: { type: String, default: "" },
  lastSeenAt: { type: Date, default: Date.now }
}, { timestamps: true });

schema.index({ role: 1, department: 1 });
schema.index({ status: 1 });

export default mongoose.model("User", schema);
