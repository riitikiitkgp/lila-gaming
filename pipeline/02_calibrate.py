"""
02_calibrate.py — Build manifest.json with per-map coordinate calibration.

Uses the exact scale/origin values from the data README:
  u = (x - origin_x) / scale
  v = (z - origin_z) / scale
  pixel_x = u * 1024
  pixel_y = (1 - v) * 1024
"""
import json
import os

OUTPUT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "data", "manifest.json")
)

# From the data README — Map Configuration table
MAP_CONFIG = {
    "AmbroseValley": {"scale": 900, "originX": -370, "originZ": -473, "minimapFile": "AmbroseValley.jpg"},
    "GrandRift":     {"scale": 581, "originX": -290, "originZ": -290, "minimapFile": "GrandRift.jpg"},
    "Lockdown":      {"scale": 1000, "originX": -500, "originZ": -500, "minimapFile": "Lockdown.jpg"},
}

IMG_SIZE = 1024


def main():
    manifest = {"maps": {}}

    for map_name, cfg in MAP_CONFIG.items():
        manifest["maps"][map_name] = {
            "minimapFile": cfg["minimapFile"],
            "scale": cfg["scale"],
            "originX": cfg["originX"],
            "originZ": cfg["originZ"],
            "imgSize": IMG_SIZE,
        }
        print(f"{map_name}: scale={cfg['scale']}, origin=({cfg['originX']}, {cfg['originZ']})")

    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nWrote {OUTPUT}")


if __name__ == "__main__":
    main()
