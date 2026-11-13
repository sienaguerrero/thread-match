"""Build site/data/dmc.json from data-raw/floss_adrianj.csv.

Applies the hex and name fixes from sharlagelfand/dmc's data-raw/floss.R (MIT).
"""

import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

HEX_FIXES = {
    "309": "BA4A4A",
    "3609": "F4AED5",
    "225": "FFDFD5",
    "210": "C39FC3",
    "3755": "93B4CE",
    "3849": "52B3AE",
    "3848": "419392",
    "890": "174923",
    "3830": "B95544",
}

ABBREVIATIONS = [
    ("Ult", "Ultra"), ("Vy", "Very"), ("Dk", "Dark"), ("Med", "Medium"),
    ("Lt", "Light"), ("Vry", "Very"), ("Md", "Medium"), ("M", "Medium"),
    ("V", "Very"), ("D", "Dark"), ("VD", "Very Dark"), ("VyDk", "Very Dark"),
    ("Grn", "Green"), ("Brn", "Brown"), ("U", "Ultra"),
]

SHADES = [
    "Ultra Very Light", "Ultra Very Dark", "Medium Very Light", "Medium Very Dark",
    "Medium Light", "Medium Dark", "Ultra Light", "Ultra Pale", "Ultra Dark",
    "Very Light", "Very Dark",
]
TRAILING_SHADES = ["Pale Light", "Light", "Pale", "Medium", "Dark", "Bright", "Deep"]

NAME_FIXES = {
    "666": "Red - Bright",
    "3846": "Turquoise - Light Bright",
    "3845": "Turquoise - Medium Bright",
    "3844": "Turquoise - Dark Bright",
    "311": "Navy Blue - Medium",
    "943": "Aquamarine - Medium",
    "890": "Pistachio Green - Ultra Dark",
    "934": "Avocado Green - Black",
    "966": "Baby Green - Medium",
    "561": "Jade - Very Dark",
    "608": "Orange - Bright",
    "407": "Desert Sand - Dark",
    "3773": "Desert Sand - Medium",
}


def clean_name(name):
    name = " ".join(name.split())
    for short, full in ABBREVIATIONS:
        name = re.sub(rf"\b{short}\b", full, name)
    name = name.replace("?", " ")
    name = " ".join(name.split())
    for shade in SHADES:
        if shade in name:
            return name.replace(shade, f"- {shade}", 1)
    for shade in TRAILING_SHADES:
        if name.endswith(shade):
            return name[: -len(shade)] + f"- {shade}"
    return name


def main():
    threads = []
    with open(ROOT / "data-raw" / "floss_adrianj.csv", newline="") as f:
        for row in csv.DictReader(f):
            num = row["Floss#"].strip()
            if num in HEX_FIXES:
                hex_code = HEX_FIXES[num]
            else:
                r, g, b = (int(row[k]) for k in ("Red", "Green", "Blue"))
                hex_code = f"{r:02X}{g:02X}{b:02X}"
            name = NAME_FIXES.get(num) or clean_name(row["Description"])
            name = name.replace("Blue Gray", "Gray Blue").replace("Sea Green", "Seagreen")
            threads.append({"id": num, "name": name, "hex": "#" + hex_code})

    out = {
        "brand": "DMC",
        "kind": "6-strand embroidery floss",
        "source": "sharlagelfand/dmc (MIT), from adrianj/CrossStitchCreator",
        "threads": threads,
    }
    path = ROOT / "site" / "data" / "dmc.json"
    path.write_text(json.dumps(out, indent=1) + "\n")
    print(f"wrote {len(threads)} threads to {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
