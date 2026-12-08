import { NextResponse } from "next/server";

export async function GET() {
  try {
    const clientId = process.env.SENTINEL_HUB_CLIENT_ID;
    const clientSecret = process.env.SENTINEL_HUB_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        {
          success: false,
          error: "Sentinel Hub credentials are missing.",
        },
        { status: 500 }
      );
    }

    const response = await fetch(
      "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token",{
        method: "POST",
        headers: {
          "Content-Type":
            "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: clientId,
          client_secret: clientSecret,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          error: data,
        },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Sentinel Hub authentication successful.",
      expiresIn: data.expires_in,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: "Authentication request failed.",
      },
      { status: 500 }
    );
  }
}