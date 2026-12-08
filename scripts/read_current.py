import xarray as xr
import sys
import json
import math


file_path = sys.argv[1]

ds = xr.open_dataset(file_path)


def clean_values(values):
    result = []

    for row in values:
        cleaned_row = []

        for value in row:
            value = float(value)

            if math.isfinite(value):
                cleaned_row.append(value)
            else:
                cleaned_row.append(None)

        result.append(cleaned_row)

    return result


uo = ds["uo"].values[0, 0]
vo = ds["vo"].values[0, 0]


result = {
    "latitude": [
        float(value)
        for value in ds["latitude"].values
    ],

    "longitude": [
        float(value)
        for value in ds["longitude"].values
    ],

    "uo": clean_values(uo),

    "vo": clean_values(vo),
}


print(
    json.dumps(
        result,
        allow_nan=False
    )
)


ds.close()