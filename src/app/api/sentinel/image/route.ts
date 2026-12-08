import { NextResponse } from "next/server";

export async function GET(
  request: Request
) {
  try {
    // ======================================================
    // 1. READ QUERY PARAMETERS
    // ======================================================

    const { searchParams } =
      new URL(request.url);

    /*
      Optional parameters:

      bbox=minLon,minLat,maxLon,maxLat

      from=YYYY-MM-DD
      to=YYYY-MM-DD

      Example:

      /api/sentinel/image?
      bbox=79.70,11.80,80.70,13.00&
      from=2026-08-20&
      to=2026-09-04
    */

    const bboxParameter =
      searchParams.get("bbox");

    const fromParameter =
      searchParams.get("from");

    const toParameter =
      searchParams.get("to");

    // ======================================================
    // 2. DEFAULT SCENE
    // ======================================================

    /*
      These defaults preserve the current prototype.

      Later, SourceWake can supply the actual Sentinel
      scene bounding box dynamically.
    */

    let bbox = [
      79.70,
      11.80,
      80.70,
      13.00,
    ];

    if (bboxParameter) {
      const values =
        bboxParameter
          .split(",")
          .map((value) =>
            Number(value.trim())
          );

      if (
        values.length !== 4 ||
        values.some(
          (value) =>
            !Number.isFinite(value)
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Invalid bbox. Expected minLon,minLat,maxLon,maxLat.",
          },
          {
            status: 400,
          }
        );
      }

      const [
        minLongitude,
        minLatitude,
        maxLongitude,
        maxLatitude,
      ] = values;

      if (
        minLongitude >=
          maxLongitude ||
        minLatitude >=
          maxLatitude ||
        minLatitude < -90 ||
        maxLatitude > 90 ||
        minLongitude < -180 ||
        maxLongitude > 180
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Invalid geographic bounding box.",
          },
          {
            status: 400,
          }
        );
      }

      bbox = values;
    }

    // ======================================================
    // 3. DEFAULT DATE RANGE
    // ======================================================

    const fromDate =
      fromParameter ||
      "2026-08-20";

    const toDate =
      toParameter ||
      "2026-09-04";

    const datePattern =
      /^\d{4}-\d{2}-\d{2}$/;

    if (
      !datePattern.test(
        fromDate
      ) ||
      !datePattern.test(
        toDate
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Invalid date format. Use YYYY-MM-DD.",
        },
        {
          status: 400,
        }
      );
    }

    // ======================================================
    // 4. SENTINEL HUB CREDENTIALS
    // ======================================================

    const clientId =
      process.env
        .SENTINEL_HUB_CLIENT_ID;

    const clientSecret =
      process.env
        .SENTINEL_HUB_CLIENT_SECRET;

    if (
      !clientId ||
      !clientSecret
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Sentinel Hub credentials are missing.",
        },
        {
          status: 500,
        }
      );
    }

    // ======================================================
    // 5. GET CDSE ACCESS TOKEN
    // ======================================================

    let tokenResponse: Response | null =
      null;

    for (
      let attempt = 1;
      attempt <= 3;
      attempt++
    ) {
      try {
        console.log(
          `Requesting Copernicus token (attempt ${attempt}/3)...`
        );

        tokenResponse =
          await fetch(
            "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token",
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/x-www-form-urlencoded",
              },

              body:
                new URLSearchParams({
                  grant_type:
                    "client_credentials",

                  client_id:
                    clientId,

                  client_secret:
                    clientSecret,
                }),

              cache: "no-store",
            }
          );

        if (
          tokenResponse.ok
        ) {
          console.log(
            "Copernicus token obtained successfully."
          );

          break;
        }

        console.warn(
          `Copernicus token attempt ${attempt} returned status ${tokenResponse.status}`
        );
      } catch (error) {
        console.warn(
          `Copernicus token attempt ${attempt} failed:`,
          error
        );
      }

      if (
        attempt < 3
      ) {
        await new Promise(
          (resolve) =>
            setTimeout(
              resolve,
              2000
            )
        );
      }
    }

    if (!tokenResponse) {
      throw new Error(
        "Unable to connect to Copernicus authentication service after 3 attempts."
      );
    }

    if (
      !tokenResponse.ok
    ) {
      const errorText =
        await tokenResponse.text();

      throw new Error(
        `Copernicus authentication failed: ${tokenResponse.status} ${errorText}`
      );
    }

    const tokenData =
      await tokenResponse.json();

    const accessToken =
      tokenData.access_token;

    if (
      !accessToken
    ) {
      throw new Error(
        "Copernicus access token was not returned."
      );
    }

    // ======================================================
    // 6. SENTINEL-1 VV SAR EVALSCRIPT
    // ======================================================

    const evalscript = `
//VERSION=3

function setup() {
  return {
    input: [{
      bands: ["VV"],
      units: "LINEAR_POWER"
    }],
    output: {
      bands: 1,
      sampleType: "UINT8"
    }
  };
}

function evaluatePixel(sample) {

  // Convert Sentinel-1 VV
  // linear power to decibels.

  const vvDb =
    10 * Math.log10(
      Math.max(
        sample.VV,
        0.000001
      )
    );

  // Typical SAR visualization range.

  const minDb = -25;
  const maxDb = 0;

  // Normalize dB to 0-255.

  let normalized =
    ((vvDb - minDb) /
      (maxDb - minDb)) *
    255;

  // Clamp.

  normalized =
    Math.max(
      0,
      Math.min(
        255,
        normalized
      )
    );

  return [normalized];
}
`;

    // ======================================================
    // 7. BUILD SENTINEL-1 TIME RANGE
    // ======================================================

    const timeFrom =
      `${fromDate}T00:00:00Z`;

    const timeTo =
      `${toDate}T23:59:59Z`;

    // ======================================================
    // 8. REQUEST SENTINEL-1 DATA
    // ======================================================

    const imageResponse =
      await fetch(
        "https://sh.dataspace.copernicus.eu/api/v1/process",
        {
          method: "POST",

          headers: {
            Authorization:
              `Bearer ${accessToken}`,

            "Content-Type":
              "application/json",

            Accept:
              "image/png",
          },

          body:
            JSON.stringify({
              input: {
                bounds: {
                  bbox,
                },

                data: [
                  {
                    type:
                      "sentinel-1-grd",

                    dataFilter: {
                      timeRange: {
                        from:
                          timeFrom,

                        to:
                          timeTo,
                      },

                      acquisitionMode:
                        "IW",

                      polarization:
                        "DV",
                    },

                    processing: {
                      orthorectify:
                        true,
                    },
                  },
                ],
              },

              output: {
                width: 1024,

                height: 1024,

                responses: [
                  {
                    identifier:
                      "default",

                    format: {
                      type:
                        "image/png",
                    },
                  },
                ],
              },

              evalscript,
            }),
        }
      );

    // ======================================================
    // 9. HANDLE SENTINEL-1 ERROR
    // ======================================================

    if (
      !imageResponse.ok
    ) {
      const errorText =
        await imageResponse.text();

      console.error(
        "Sentinel-1 Processing API error:",
        errorText
      );

      return NextResponse.json(
        {
          success: false,

          error:
            "Sentinel-1 image request failed.",

          details:
            errorText,
        },
        {
          status:
            imageResponse.status,
        }
      );
    }

    // ======================================================
    // 10. VERIFY IMAGE RESPONSE
    // ======================================================

    const contentType =
      imageResponse.headers.get(
        "content-type"
      ) || "";

    if (
      !contentType.includes(
        "image/"
      )
    ) {
      const responseText =
        await imageResponse.text();

      console.error(
        "Expected image but received:",
        contentType,
        responseText.slice(
          0,
          500
        )
      );

      return NextResponse.json(
        {
          success: false,

          error:
            "Sentinel Hub did not return an image.",

          contentType,
        },
        {
          status: 502,
        }
      );
    }

    // ======================================================
    // 11. RETURN SAR IMAGE
    // ======================================================

    const imageBuffer =
      await imageResponse.arrayBuffer();

    if (
      imageBuffer.byteLength ===
      0
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "Sentinel-1 returned an empty image.",
        },
        {
          status: 502,
        }
      );
    }

    console.log(
      "Sentinel image content-type:",
      contentType
    );

    console.log(
      "SAR geographic bounds:",
      {
        west: bbox[0],
        south: bbox[1],
        east: bbox[2],
        north: bbox[3],
      }
    );

    console.log(
      "Sentinel image bytes:",
      imageBuffer.byteLength
    );

    return new NextResponse(
      imageBuffer,
      {
        status: 200,

        headers: {
          "Content-Type":
            "image/png",

          "Cache-Control":
            "no-store",

          /*
            These headers allow the detection
            route and frontend components to know
            exactly which geographic scene was
            requested.
          */

          "X-SourceWake-BBox":
            bbox.join(","),

          "X-SourceWake-From":
            fromDate,

          "X-SourceWake-To":
            toDate,
        },
      }
    );
  } catch (error) {
    console.error(
      "Sentinel-1 image error:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        error:
          "Sentinel-1 image request failed.",

        details:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      {
        status: 500,
      }
    );
  }
}