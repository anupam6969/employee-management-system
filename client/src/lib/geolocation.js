export const LOCATION_PERMISSION_MESSAGE = "Location permission required to mark attendance. Please enable location access in your browser/device settings and try again.";
export const LOCATION_UNSUPPORTED_MESSAGE = "Your browser doesn't support location services. Please use a supported browser.";
export const LOCATION_UNAVAILABLE_MESSAGE = "Unable to capture your current location. Please check location services and try again.";

export const getCurrentAttendanceLocation = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject({ code: "UNSUPPORTED" });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy
      }),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });

export const getLocationErrorType = (error) => {
  if (error?.code === "UNSUPPORTED") return "unsupported";
  if (error?.code === 1) return "permission-denied";
  if (Number.isInteger(error?.code)) return "unavailable";
  return "";
};

export const getLocationErrorMessage = (type) => {
  if (type === "unsupported") return LOCATION_UNSUPPORTED_MESSAGE;
  if (type === "permission-denied") return LOCATION_PERMISSION_MESSAGE;
  return LOCATION_UNAVAILABLE_MESSAGE;
};
