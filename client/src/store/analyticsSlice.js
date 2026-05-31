import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import api from "../lib/api";

export const fetchAdminAnalytics = createAsyncThunk("analytics/fetchAdmin", async () => {
  const [summaryRes, monthlyRes] = await Promise.all([
    api.get("/dashboard/summary"),
    api.get("/reports/monthly")
  ]);
  return {
    summary: summaryRes.data,
    monthlyReport: monthlyRes.data
  };
});

const analyticsSlice = createSlice({
  name: "analytics",
  initialState: { summary: null, monthlyReport: null, loading: false, error: "" },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAdminAnalytics.pending, (state) => {
        state.loading = true;
        state.error = "";
      })
      .addCase(fetchAdminAnalytics.fulfilled, (state, action) => {
        state.loading = false;
        state.summary = action.payload.summary;
        state.monthlyReport = action.payload.monthlyReport;
      })
      .addCase(fetchAdminAnalytics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || "Unable to load analytics";
      });
  }
});

export default analyticsSlice.reducer;
