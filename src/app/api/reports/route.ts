import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isValidIsoDate, validateDateRange } from "@/lib/reports/calculations";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const rawStart = searchParams.get("startDate");
  const rawEnd = searchParams.get("endDate");
  const rawToday = searchParams.get("today");

  const startDate = rawStart && rawStart.trim() !== "" ? rawStart.trim() : null;
  const endDate = rawEnd && rawEnd.trim() !== "" ? rawEnd.trim() : null;

  const rangeCheck = validateDateRange(startDate, endDate);
  if (!rangeCheck.valid) {
    return NextResponse.json({ error: rangeCheck.error }, { status: 400 });
  }

  let todayDate: string | null = null;
  if (rawToday && rawToday.trim() !== "") {
    if (!isValidIsoDate(rawToday.trim())) {
      return NextResponse.json(
        { error: "Invalid reference date format. Expected YYYY-MM-DD." },
        { status: 400 }
      );
    }
    todayDate = rawToday.trim();
  }

  const { data, error } = await supabase.rpc("get_financial_report", {
    p_start_date: startDate,
    p_end_date: endDate,
    p_today: todayDate,
  });

  if (error) {
    return NextResponse.json(
      { error: "Failed to load financial report." },
      { status: 500 }
    );
  }

  return NextResponse.json(data, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
