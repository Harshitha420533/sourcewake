import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const latitude = searchParams.get("latitude");
    const longitude = searchParams.get("longitude");
    const date = searchParams.get("date");

    if (!latitude || !longitude || !date) {
      return NextResponse.json(
        {
          success: false,
          error:
            "latitude, longitude and date are required.",
        },
        { status: 400 }
      );
    }

    const url =
      `https://archive-api.open-meteo.com/v1/archive` +
      `?latitude=${encodeURIComponent(latitude)}` +
      `&longitude=${encodeURIComponent(longitude)}` +
      `&start_date=${encodeURIComponent(date)}` +
      `&end_date=${encodeURIComponent(date)}` +
      `&hourly=wind_speed_10m,wind_direction_10m` +
      `&wind_speed_unit=ms`;

    const response = await fetch(url, {
      cache: "no-store",
    });

    if (!response.ok) {
      const errorText = await response.text();

      console.error(
        "Open-Meteo error:",
        errorText
      );

      return NextResponse.json(
        {
          success: false,
          error: "Historical wind data request failed.",
        },
        { status: response.status }
      );
    }

    const data = await response.json();

    if (
      !data.hourly ||
      !data.hourly.time ||
      !data.hourly.wind_speed_10m ||
      !data.hourly.wind_direction_10m
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Wind data was not returned.",
        },
        { status: 502 }
      );
    }

    const hourlyData = data.hourly.time.map(
      (time: string, index: number) => ({
        time,
        speed: data.hourly.wind_speed_10m[index],
        direction:
          data.hourly.wind_direction_10m[index],
        units: "m/s",
      })
    );

    return NextResponse.json({
      success: true,

      location: {
        latitude: Number(latitude),
        longitude: Number(longitude),
      },

      date,

      source: "Open-Meteo historical weather data",

      hourly: hourlyData,

      message:
        "Real historical wind data retrieved successfully.",
    });
  } catch (error) {
    console.error(
      "Wind API error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Historical wind data retrieval failed.",
      },
      { status: 500 }
    );
  }
}