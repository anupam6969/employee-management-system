export const accessCookieName = "ems_access_token";
export const refreshCookieName = "ems_refresh_token";

const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  partitioned: isProduction,
  maxAge
});

export const setAccessCookie = (res, accessToken) => {
  res.cookie(
    accessCookieName,
    accessToken,
    cookieOptions(Number(process.env.ACCESS_COOKIE_MAX_AGE_MS || 15 * 60 * 1000))
  );
};

export const setRefreshCookie = (res, refreshToken) => {
  res.cookie(
    refreshCookieName,
    refreshToken,
    cookieOptions(Number(process.env.REFRESH_COOKIE_MAX_AGE_MS || 7 * 24 * 60 * 60 * 1000))
  );
};

export const clearAuthCookies = (res) => {
  const options = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    partitioned: isProduction
  };

  res.clearCookie(accessCookieName, options);
  res.clearCookie(refreshCookieName, options);
};
