import { NextResponse } from "next/server";
import sharp from "sharp";
import { isLand } from "@/lib/landMask";

type Point = {
  x: number;
  y: number;
};

type Region = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  pixelCount: number;
};

type Candidate = {
  rank: number;

  center: {
    latitude: number;
    longitude: number;
  };

  boundingBox: {
    north: number;
    south: number;
    east: number;
    west: number;
  };

  pixelCount: number;
  areaPercentage: number;
  oceanFraction: number;
  compactness: number;
  aspectRatio: number;
  score: number;
  confidence: string;
  oceanCandidate: boolean;
  rejectedReason?: string;
};

export async function GET(request: Request) {
  try {
    // ======================================================
    // 1. GET SENTINEL-1 SAR IMAGE
    // ======================================================
const requestUrl =
  new URL(request.url);

const bbox =
  requestUrl.searchParams.get(
    "bbox"
  );

const from =
  requestUrl.searchParams.get(
    "from"
  );

const to =
  requestUrl.searchParams.get(
    "to"
  );

const imageParams =
  new URLSearchParams();

if (bbox) {
  imageParams.set(
    "bbox",
    bbox
  );
}

if (from) {
  imageParams.set(
    "from",
    from
  );
}

if (to) {
  imageParams.set(
    "to",
    to
  );
}

const imageUrl =
  `http://localhost:3000/api/sentinel/image?${imageParams.toString()}`;

const imageResponse =
  await fetch(
    imageUrl,
    {
      cache: "no-store",
    }
  );

    if (!imageResponse.ok) {
      throw new Error(
        `Sentinel-1 image request failed: ${imageResponse.status}`
      );
    }

    // ======================================================
    // 2. VERIFY IMAGE RESPONSE
    // ======================================================

    const imageContentType =
      imageResponse.headers.get("content-type") || "";

    console.log(
      "Sentinel image content-type:",
      imageContentType
    );

    if (!imageContentType.startsWith("image/")) {
      const responseText = await imageResponse.text();

      console.error(
        "Expected Sentinel image but received:",
        responseText.slice(0, 500)
      );

      throw new Error(
        `Sentinel image endpoint returned ${imageContentType} instead of an image`
      );
    }

    // ======================================================
    // 3. READ GEOGRAPHIC BOUNDS
    // ======================================================

    const bboxHeader =
      imageResponse.headers.get(
        "X-SourceWake-BBox"
      );

    if (!bboxHeader) {
      throw new Error(
        "Sentinel image did not provide geographic bounds."
      );
    }

    const bboxValues = bboxHeader
      .split(",")
      .map((value) => Number(value.trim()));

    if (
      bboxValues.length !== 4 ||
      bboxValues.some(
        (value) => !Number.isFinite(value)
      )
    ) {
      throw new Error(
        "Invalid geographic bounds returned by Sentinel image endpoint."
      );
    }

    const [
      mapWest,
      mapSouth,
      mapEast,
      mapNorth,
    ] = bboxValues;

    console.log(
      "SAR geographic bounds:",
      {
        west: mapWest,
        south: mapSouth,
        east: mapEast,
        north: mapNorth,
      }
    );

    // ======================================================
    // 4. READ IMAGE BUFFER
    // ======================================================

    const imageBuffer = Buffer.from(
      await imageResponse.arrayBuffer()
    );

    if (imageBuffer.length === 0) {
      throw new Error(
        "Sentinel-1 image response was empty."
      );
    }

    console.log(
      "Sentinel image bytes:",
      imageBuffer.length
    );

    // ======================================================
    // 5. CONVERT IMAGE TO GRAYSCALE
    // ======================================================

    const {
      data,
      info,
    } = await sharp(imageBuffer)
      .grayscale()
      .raw()
      .toBuffer({
        resolveWithObject: true,
      });

    const width = info.width;
    const height = info.height;

    if (!width || !height) {
      throw new Error(
        "Invalid Sentinel-1 image dimensions."
      );
    }

    const pixels = new Uint8Array(
      width * height
    );

    for (
      let i = 0;
      i < pixels.length;
      i++
    ) {
      pixels[i] = data[i];
    }

    // ======================================================
    // 6. DARK ANOMALY DETECTION
    // ======================================================

    const WINDOW_RADIUS = 12;
    const DARK_DIFFERENCE = 25;

    const candidateMask =
      new Uint8Array(
        width * height
      );

    let candidatePixels = 0;

    for (
      let y = WINDOW_RADIUS;
      y < height - WINDOW_RADIUS;
      y++
    ) {
      for (
        let x = WINDOW_RADIUS;
        x < width - WINDOW_RADIUS;
        x++
      ) {
        const centerIndex =
          y * width + x;

        const centerValue =
          pixels[centerIndex];

        let sum = 0;
        let count = 0;

        for (
          let dy = -WINDOW_RADIUS;
          dy <= WINDOW_RADIUS;
          dy += 3
        ) {
          for (
            let dx = -WINDOW_RADIUS;
            dx <= WINDOW_RADIUS;
            dx += 3
          ) {
            if (
              dx === 0 &&
              dy === 0
            ) {
              continue;
            }

            const nx = x + dx;
            const ny = y + dy;

            const neighborIndex =
              ny * width + nx;

            sum +=
              pixels[neighborIndex];

            count++;
          }
        }

        const localMean =
          sum / count;

        const darknessDifference =
          localMean - centerValue;

        if (
          darknessDifference >=
          DARK_DIFFERENCE
        ) {
          candidateMask[
            centerIndex
          ] = 1;

          candidatePixels++;
        }
      }
    }

    // ======================================================
    // 7. CONNECTED COMPONENT ANALYSIS
    // ======================================================

    const visited =
      new Uint8Array(
        width * height
      );

    const MIN_REGION_SIZE = 150;

    const regions: Region[] = [];

    const directions: Point[] = [
      {
        x: 1,
        y: 0,
      },
      {
        x: -1,
        y: 0,
      },
      {
        x: 0,
        y: 1,
      },
      {
        x: 0,
        y: -1,
      },
    ];

    for (
      let y = 0;
      y < height;
      y++
    ) {
      for (
        let x = 0;
        x < width;
        x++
      ) {
        const index =
          y * width + x;

        if (
          candidateMask[index] === 0 ||
          visited[index] === 1
        ) {
          continue;
        }

        const queue: Point[] = [
          {
            x,
            y,
          },
        ];

        visited[index] = 1;

        let pixelCount = 0;

        let minX = x;
        let minY = y;
        let maxX = x;
        let maxY = y;

        let queueIndex = 0;

        while (
          queueIndex <
          queue.length
        ) {
          const current =
            queue[queueIndex];

          queueIndex++;

          pixelCount++;

          minX = Math.min(
            minX,
            current.x
          );

          minY = Math.min(
            minY,
            current.y
          );

          maxX = Math.max(
            maxX,
            current.x
          );

          maxY = Math.max(
            maxY,
            current.y
          );

          for (
            const direction of
              directions
          ) {
            const nx =
              current.x +
              direction.x;

            const ny =
              current.y +
              direction.y;

            if (
              nx < 0 ||
              nx >= width ||
              ny < 0 ||
              ny >= height
            ) {
              continue;
            }

            const neighborIndex =
              ny * width + nx;

            if (
              candidateMask[
                neighborIndex
              ] === 1 &&
              visited[
                neighborIndex
              ] === 0
            ) {
              visited[
                neighborIndex
              ] = 1;

              queue.push({
                x: nx,
                y: ny,
              });
            }
          }
        }

        if (
          pixelCount >=
          MIN_REGION_SIZE
        ) {
          regions.push({
            minX,
            minY,
            maxX,
            maxY,
            pixelCount,
          });
        }
      }
    }

    // ======================================================
    // 8. PIXEL → GEOGRAPHIC COORDINATE
    // ======================================================

    function pixelToCoordinate(
      x: number,
      y: number
    ) {
      const longitude =
        mapWest +
        (x / width) *
          (mapEast - mapWest);

      const latitude =
        mapNorth -
        (y / height) *
          (mapNorth - mapSouth);

      return {
        latitude: Number(
          latitude.toFixed(5)
        ),

        longitude: Number(
          longitude.toFixed(5)
        ),
      };
    }

    // ======================================================
    // 9. GLOBAL LAND / OCEAN MASK
    // ======================================================

    const MIN_OCEAN_FRACTION = 0.35;

    function isPlausiblyOffshore(
      latitude: number,
      longitude: number
    ) {
      if (
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return false;
      }

      // Real global land-sea check.
      // Land = false
      // Water = true
      return !isLand(
        latitude,
        longitude
      );
    }

    // ======================================================
    // 10. CALCULATE OCEAN FRACTION
    // ======================================================

    function calculateOceanFraction(
      region: Region
    ) {
      let oceanPixels = 0;

      const sampleStep = 4;

      let totalSamples = 0;

      for (
        let y = region.minY;
        y <= region.maxY;
        y += sampleStep
      ) {
        for (
          let x = region.minX;
          x <= region.maxX;
          x += sampleStep
        ) {
          const coordinate =
            pixelToCoordinate(
              x,
              y
            );

          totalSamples++;

          if (
            isPlausiblyOffshore(
              coordinate.latitude,
              coordinate.longitude
            )
          ) {
            oceanPixels++;
          }
        }
      }

      if (
        totalSamples === 0
      ) {
        return 0;
      }

      return Math.min(
        1,
        oceanPixels /
          totalSamples
      );
    }

    // ======================================================
    // 11. SCORE REGIONS
    // ======================================================

    const analyzedCandidates:
      Candidate[] =
      regions.map(
        (region) => {
          const topLeft =
            pixelToCoordinate(
              region.minX,
              region.minY
            );

          const bottomRight =
            pixelToCoordinate(
              region.maxX,
              region.maxY
            );

          const centerX =
            (region.minX +
              region.maxX) /
            2;

          const centerY =
            (region.minY +
              region.maxY) /
            2;

          const center =
            pixelToCoordinate(
              centerX,
              centerY
            );

          // ----------------------------------------------
          // OCEAN FRACTION
          // ----------------------------------------------

          const oceanFraction =
            calculateOceanFraction(
              region
            );

          const oceanCandidate =
            oceanFraction >=
            MIN_OCEAN_FRACTION;

          // ----------------------------------------------
          // REGION GEOMETRY
          // ----------------------------------------------

          const regionWidth =
            region.maxX -
            region.minX +
            1;

          const regionHeight =
            region.maxY -
            region.minY +
            1;

          const boundingArea =
            regionWidth *
            regionHeight;

          const compactness =
            region.pixelCount /
            boundingArea;

          const aspectRatio =
            Math.max(
              regionWidth /
                regionHeight,

              regionHeight /
                regionWidth
            );

          // ----------------------------------------------
          // SIZE SCORE
          // ----------------------------------------------

          let sizeScore = 0;

          if (
            region.pixelCount >=
              300 &&
            region.pixelCount <=
              5000
          ) {
            sizeScore = 30;
          } else if (
            region.pixelCount >=
              150 &&
            region.pixelCount < 300
          ) {
            sizeScore = 15;
          } else if (
            region.pixelCount > 5000 &&
            region.pixelCount <=
              10000
          ) {
            sizeScore = 18;
          } else {
            sizeScore = 5;
          }

          // ----------------------------------------------
          // OCEAN SCORE
          // ----------------------------------------------

          const oceanScore =
            oceanCandidate
              ? 30
              : 0;

          // ----------------------------------------------
          // COMPACTNESS SCORE
          // ----------------------------------------------

          let compactnessScore =
            compactness * 25;

          compactnessScore =
            Math.min(
              25,
              compactnessScore
            );

          // ----------------------------------------------
          // SHAPE PENALTY
          // ----------------------------------------------

          let shapePenalty = 0;

          if (
            aspectRatio > 6
          ) {
            shapePenalty = 20;
          } else if (
            aspectRatio > 4
          ) {
            shapePenalty = 12;
          } else if (
            aspectRatio > 3
          ) {
            shapePenalty = 6;
          }

          // ----------------------------------------------
          // HUGE REGION PENALTY
          // ----------------------------------------------

          let hugeRegionPenalty =
            0;

          if (
            region.pixelCount >
            10000
          ) {
            hugeRegionPenalty = 20;
          } else if (
            region.pixelCount >
            5000
          ) {
            hugeRegionPenalty = 10;
          }

          // ----------------------------------------------
          // FINAL SCORE
          // ----------------------------------------------

          const rawScore =
            sizeScore +
            oceanScore +
            compactnessScore -
            shapePenalty -
            hugeRegionPenalty;

          const score =
            Math.round(
              Math.max(
                0,
                Math.min(
                  100,
                  rawScore
                )
              )
            );

          // ----------------------------------------------
          // CONFIDENCE
          // ----------------------------------------------

          let confidence = "Low";

          if (
            score >= 75
          ) {
            confidence =
              "High";
          } else if (
            score >= 50
          ) {
            confidence =
              "Medium";
          }

          // ----------------------------------------------
          // REJECTION REASON
          // ----------------------------------------------

          let rejectedReason:
            | string
            | undefined;

          if (
            !oceanCandidate
          ) {
            rejectedReason =
              "Insufficient offshore geographic evidence";
          } else if (
            aspectRatio > 6
          ) {
            rejectedReason =
              "Highly elongated region";
          } else if (
            region.pixelCount >
            10000
          ) {
            rejectedReason =
              "Region too large";
          }

          return {
            rank: 0,

            center,

            boundingBox: {
              north:
                topLeft.latitude,

              south:
                bottomRight.latitude,

              east:
                bottomRight.longitude,

              west:
                topLeft.longitude,
            },

            pixelCount:
              region.pixelCount,

            areaPercentage:
              Number(
                (
                  (region.pixelCount /
                    (width *
                      height)) *
                  100
                ).toFixed(3)
              ),

            oceanFraction:
              Number(
                oceanFraction.toFixed(
                  3
                )
              ),

            compactness:
              Number(
                compactness.toFixed(
                  3
                )
              ),

            aspectRatio:
              Number(
                aspectRatio.toFixed(
                  2
                )
              ),

            score,

            confidence,

            oceanCandidate,

            rejectedReason,
          };
        }
      );

    // ======================================================
    // 12. REMOVE POOR CANDIDATES
    // ======================================================

    const MINIMUM_CANDIDATE_SCORE =
      40;

    const validCandidates =
      analyzedCandidates
        .filter(
          (candidate: Candidate) =>
            candidate.oceanCandidate &&
            candidate.score >=
              MINIMUM_CANDIDATE_SCORE
        )
        .sort(
          (
            a: Candidate,
            b: Candidate
          ) =>
            b.score -
            a.score
        )
        .slice(
          0,
          10
        );

    // ======================================================
    // 13. RE-RANK FINAL CANDIDATES
    // ======================================================

    validCandidates.forEach(
      (
        candidate: Candidate,
        index: number
      ) => {
        candidate.rank =
          index + 1;
      }
    );

    // ======================================================
    // 14. READ ANALYSIS PERIOD
    // ======================================================

    const analysisFrom =
      imageResponse.headers.get(
        "X-SourceWake-From"
      );

    const analysisTo =
      imageResponse.headers.get(
        "X-SourceWake-To"
      );

    // ======================================================
    // 15. RETURN DETECTION RESULT
    // ======================================================

    const result = {
      success: true,

      image: {
        width,
        height,
      },

      geographicBounds: {
        west: mapWest,
        south: mapSouth,
        east: mapEast,
        north: mapNorth,
      },

      analysisPeriod: {
        from:
          analysisFrom ||
          null,

        to:
          analysisTo ||
          null,
      },

      parameters: {
        windowRadius:
          WINDOW_RADIUS,

        darkDifference:
          DARK_DIFFERENCE,

        minimumRegionSize:
          MIN_REGION_SIZE,

        minimumOceanFraction:
          MIN_OCEAN_FRACTION,

        minimumCandidateScore:
          MINIMUM_CANDIDATE_SCORE,
      },

      detection: {
        candidatePixels,

        candidatePercentage:
          Number(
            (
              (candidatePixels /
                (width *
                  height)) *
              100
            ).toFixed(2)
          ),

        totalRegionsDetected:
          regions.length,

        oceanCandidates:
          analyzedCandidates.filter(
            (candidate: Candidate) =>
              candidate.oceanCandidate
          ).length,

        finalCandidates:
          validCandidates.length,

        candidates:
          validCandidates,
      },

      message:
        "SAR dark-anomaly detection, dynamic georeferencing, global land-sea screening, geometry analysis and candidate scoring completed.",
    };

    // ======================================================
    // 16. LOG RESULT
    // ======================================================

    console.log(
      "SAR detection completed:",
      {
        width,
        height,

        geographicBounds: {
          west: mapWest,
          south: mapSouth,
          east: mapEast,
          north: mapNorth,
        },

        regions:
          regions.length,

        candidates:
          validCandidates.length,
      }
    );

    // ======================================================
    // 17. RETURN JSON
    // ======================================================

    return NextResponse.json(
      result
    );
  } catch (error) {
    console.error(
      "SAR detection error:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        error:
          "SAR detection failed.",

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