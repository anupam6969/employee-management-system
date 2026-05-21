export const getWebAuthnConfig = () => ({
  rpName: process.env.WEBAUTHN_RP_NAME || "Employee Management System",
  rpID: process.env.WEBAUTHN_RP_ID || "localhost",
  origin: process.env.WEBAUTHN_ORIGIN || process.env.CLIENT_URL || "http://localhost:5173"
});

export const credentialIdToBase64URL = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  return Buffer.from(value).toString("base64url");
};
