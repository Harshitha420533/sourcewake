import { NextResponse } from "next/server";
import { execFile } from "child_process";
import path from "path";
import fs from "fs/promises";

const COPERNICUS_EXE =
  "C:\\Users\\ADMIN\\AppData\\Roaming\\Python\\Python314\\Scripts\\copernicusmarine.exe";

const DATASET_ID =
  "cmems_mod_glo_phy-cur_anfc_0.083deg_P1D-m";

const SURFACE_DEPTH = "0.49402499198913574";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const latitude = Number(
      searchParams.get("latitude") ?? "12.35"
    );

    const longitude = Number(
      searchParams.get("longitude") ?? "80.04"
    );

    const date =
      searchParams.get("date") ??
      new Date().toISOString().split("T")[0];

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid latitude or longitude",
        },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid date. Use YYYY-MM-DD.",
        },
        { status: 400 }
      );
    }

    const projectRoot = process.cwd();

    const outputDirectory = path.join(
      projectRoot,
      "copernicus-cache"
    );

    await fs.mkdir(outputDirectory, {
      recursive: true,
    });

    const latitudePadding = 0.5;
    const longitudePadding = 0.5;

    const minimumLatitude = latitude - latitudePadding;
    const maximumLatitude = latitude + latitudePadding;

    const minimumLongitude = longitude - longitudePadding;
    const maximumLongitude = longitude + longitudePadding;

    const args = [
      "subset",

      "--dataset-id",
      DATASET_ID,

      "--variable",
      "uo",

      "--variable",
      "vo",

      "--start-datetime",
      `${date}T00:00:00`,

      "--end-datetime",
      `${date}T00:00:00`,

      "--minimum-longitude",
      minimumLongitude.toFixed(4),

      "--maximum-longitude",
      maximumLongitude.toFixed(4),

      "--minimum-latitude",
      minimumLatitude.toFixed(4),

      "--maximum-latitude",
      maximumLatitude.toFixed(4),

      "--minimum-depth",
      SURFACE_DEPTH,

      "--maximum-depth",
      SURFACE_DEPTH,

      "--output-directory",
      outputDirectory,
    ];

    console.log(
      "Requesting Copernicus current data:",
      {
        date,
        latitude,
        longitude,
      }
    );

    await new Promise<void>((resolve, reject) => {
      execFile(
        COPERNICUS_EXE,
        args,
        {
          maxBuffer: 1024 * 1024 * 20,
        },
        (error, stdout, stderr) => {
          if (stdout) {
            console.log(
              "Copernicus:",
              stdout
            );
          }

          if (stderr) {
            console.log(
              "Copernicus stderr:",
              stderr
            );
          }

          if (error) {
            console.error(
              "Copernicus download error:",
              error
            );

            reject(error);
            return;
          }

          resolve();
        }
      );
    });

    /*
     * Find the newest NetCDF file created by
     * the Copernicus download.
     */
    const files = await fs.readdir(
      outputDirectory
    );

    const ncFiles = files.filter(
      (file) => file.endsWith(".nc")
    );

    if (ncFiles.length === 0) {
      throw new Error(
        "Copernicus download completed but no NetCDF file was found."
      );
    }

    const fileStats = await Promise.all(
      ncFiles.map(async (file) => {
        const fullPath = path.join(
          outputDirectory,
          file
        );

        const stats = await fs.stat(fullPath);

        return {
          file,
          fullPath,
          modified: stats.mtimeMs,
        };
      })
    );

    fileStats.sort(
      (a, b) => b.modified - a.modified
    );

    const ncFile = fileStats[0].fullPath;

    console.log(
      "Using NetCDF file:",
      ncFile
    );

    /*
     * Read the NetCDF file using the existing
     * Python/xarray helper.
     */
    const pythonScript = path.join(
      projectRoot,
      "scripts",
      "read_current.py"
    );

    const data = await new Promise<string>(
      (resolve, reject) => {
        execFile(
          "python",
          [
            pythonScript,
            ncFile,
          ],
          {
            maxBuffer: 1024 * 1024 * 20,
          },
          (error, stdout, stderr) => {
            if (error) {
              console.error(
                "Python error:",
                stderr
              );

              reject(error);
              return;
            }

            resolve(stdout);
          }
        );
      }
    );

    const currentData = JSON.parse(data);

    return NextResponse.json({
      success: true,

      source: "Copernicus Marine",

      dataset: DATASET_ID,

      units: "m/s",

      requestedLocation: {
        latitude,
        longitude,
      },

      requestedDate: date,

      geographicBounds: {
        minimumLatitude,
        maximumLatitude,
        minimumLongitude,
        maximumLongitude,
      },

      surfaceDepthMeters:
        Number(SURFACE_DEPTH),

      file: path.basename(ncFile),

      ...currentData,
    });
  } catch (error) {
    console.error(
      "Current API error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to load Copernicus ocean current data",
      },
      {
        status: 500,
      }
    );
  }
}