export const startRfidSerialBridge = async (app) => {
  const portPath = process.env.RFID_SERIAL_PORT;
  const serviceToken = process.env.RFID_SERVICE_TOKEN;

  if (!portPath) return;
  if (!serviceToken) {
    console.warn("RFID_SERIAL_PORT is set but RFID_SERVICE_TOKEN is missing. Serial RFID bridge disabled.");
    return;
  }

  try {
    const { SerialPort } = await import("serialport");
    const { ReadlineParser } = await import("@serialport/parser-readline");
    const port = new SerialPort({
      path: portPath,
      baudRate: Number(process.env.RFID_BAUD_RATE || 9600)
    });
    const parser = port.pipe(new ReadlineParser({ delimiter: process.env.RFID_LINE_DELIMITER || "\n" }));

    parser.on("data", async (value) => {
      const cardNumber = String(value || "").trim();
      if (!cardNumber) return;

      try {
        const baseUrl = process.env.API_BASE_URL || `http://localhost:${process.env.PORT || 5000}/api`;
        const response = await fetch(`${baseUrl}/rfid/scan/device`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-rfid-service-token": serviceToken
          },
          body: JSON.stringify({ cardNumber, action: "checkin" })
        });

        const payload = await response.json().catch(() => ({}));
        app.get("io")?.emit("rfid:scan", {
          ok: response.ok,
          cardNumber,
          payload,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        console.error("RFID serial scan failed:", error.message);
      }
    });

    port.on("open", () => console.log(`RFID serial bridge listening on ${portPath}`));
    port.on("error", (error) => console.error("RFID serial bridge error:", error.message));
  } catch (error) {
    console.error("RFID serial bridge could not start:", error.message);
  }
};
