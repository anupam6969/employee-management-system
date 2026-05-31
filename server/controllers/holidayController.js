import Holiday from "../models/Holiday.js";

export const getHolidays = async (req, res) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const year = Number(req.query.year || today.getFullYear());

  const query = req.query.all === "true"
    ? {}
    : req.query.year
      ? { date: { $gte: new Date(year, 0, 1), $lte: new Date(year, 11, 31, 23, 59, 59, 999) } }
      : { date: { $gte: today } };

  const holidays = await Holiday.find(query).sort({ date: 1 });
  const merged = mergeNationalHolidays(year, holidays);
  res.json(merged);
};

export const createHoliday = async (req, res) => {
  const holiday = await Holiday.create({
    ...req.body,
    type: req.body.type || "Regional",
    isNationalHoliday: req.body.type === "National",
    createdBy: req.user.id
  });

  res.status(201).json(holiday);
};

export const deleteHoliday = async (req, res) => {
  const holiday = await Holiday.findById(req.params.id);

  if (!holiday) {
    return res.status(404).json({ message: "Holiday not found" });
  }

  if (holiday.isNationalHoliday || holiday.type === "National") {
    return res.status(400).json({ message: "National holidays cannot be deleted" });
  }

  await holiday.deleteOne();

  res.json({ message: "Holiday deleted successfully" });
};

const mergeNationalHolidays = (year, holidays = []) => {
  const byDate = new Map();

  getIndianNationalHolidays(year).forEach((holiday) => {
    byDate.set(dateKey(holiday.date), holiday);
  });

  holidays.forEach((holiday) => {
    const source = typeof holiday.toObject === "function" ? holiday.toObject() : holiday;
    byDate.set(dateKey(source.date), source);
  });

  return Array.from(byDate.values()).sort((a, b) => new Date(a.date) - new Date(b.date));
};

const getIndianNationalHolidays = (year) => [
  { _id: `national-${year}-republic-day`, name: "Republic Day", date: new Date(year, 0, 26), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-holi`, name: "Holi", date: new Date(year, 2, 4), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-good-friday`, name: "Good Friday", date: new Date(year, 3, 3), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-ambedkar-jayanti`, name: "Ambedkar Jayanti", date: new Date(year, 3, 14), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-labour-day`, name: "Labour Day", date: new Date(year, 4, 1), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-independence-day`, name: "Independence Day", date: new Date(year, 7, 15), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-gandhi-jayanti`, name: "Gandhi Jayanti", date: new Date(year, 9, 2), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-dussehra`, name: "Dussehra", date: new Date(year, 9, 20), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-diwali`, name: "Diwali", date: new Date(year, 10, 8), type: "National", isNationalHoliday: true },
  { _id: `national-${year}-christmas`, name: "Christmas", date: new Date(year, 11, 25), type: "National", isNationalHoliday: true }
];

const dateKey = (value) => new Date(value).toISOString().slice(0, 10);
