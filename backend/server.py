"""
Silicon EDA Backend - FastAPI wrapper around KLayout tools.
Runs alongside KLayout. The MCP server on Manufact Cloud calls this.

Usage:
    pip install fastapi uvicorn
    python server.py
"""

import json
import os
import subprocess
import base64
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional

app = FastAPI(title="Silicon EDA Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

KLAYOUT_BIN = os.environ.get("KLAYOUT_BIN", "/Applications/KLayout/klayout.app/Contents/MacOS/klayout")
WORK_DIR = os.environ.get("WORK_DIR", "/tmp/silicon-eda")
os.makedirs(WORK_DIR, exist_ok=True)

_current_layout: Optional[str] = None


def run_klayout_script(script: str) -> dict:
    """Run a Python script inside KLayout batch mode and return JSON output."""
    script_path = os.path.join(WORK_DIR, "tool_script.py")
    output_path = os.path.join(WORK_DIR, "tool_output.json")

    if os.path.exists(output_path):
        os.remove(output_path)

    wrapped = f"""
import json
import sys
sys.path.insert(0, "{WORK_DIR}")

_output_path = "{output_path}"

try:
{_indent(script, 4)}
except Exception as e:
    with open(_output_path, "w") as f:
        json.dump({{"error": str(e)}}, f)
"""
    with open(script_path, "w") as f:
        f.write(wrapped)

    try:
        result = subprocess.run(
            [KLAYOUT_BIN, "-b", "-r", script_path],
            capture_output=True, text=True, timeout=120,
            cwd=WORK_DIR,
        )
    except subprocess.TimeoutExpired:
        return {"error": "KLayout script timed out (120s)"}
    except FileNotFoundError:
        return {"error": f"KLayout not found at {KLAYOUT_BIN}"}

    if os.path.exists(output_path):
        with open(output_path, "r") as f:
            return json.load(f)

    return {
        "error": "No output produced",
        "stdout": result.stdout[-500:] if result.stdout else "",
        "stderr": result.stderr[-500:] if result.stderr else "",
    }


def _indent(text: str, spaces: int) -> str:
    prefix = " " * spaces
    return "\n".join(prefix + line for line in text.splitlines())


# Helper KLayout snippet to find a cell robustly (handles multi-top-cell layouts)
FIND_CELL_SNIPPET = """
def _find_cell(layout, name=""):
    if name:
        for c in layout.each_cell():
            if c.name == name:
                return c
    try:
        return layout.top_cell()
    except Exception:
        best = None
        for c in layout.each_cell():
            if best is None or c.bbox().area() > best.bbox().area():
                best = c
        return best
"""


@app.get("/health")
def health():
    return {"status": "ok", "klayout": KLAYOUT_BIN, "work_dir": WORK_DIR}


@app.post("/tools/load_gds")
def tool_load_gds(req: dict):
    path = req.get("path", "")
    if not path:
        raise HTTPException(400, "path is required")

    global _current_layout
    _current_layout = path
    work = WORK_DIR

    script = f"""
import pya
import json
import base64

{FIND_CELL_SNIPPET}

layout = pya.Layout()
layout.read("{path}")
cell = _find_cell(layout)
cell_name = cell.name if cell else "unknown"

num_cells = 0
for c in layout.each_cell():
    num_cells += 1

layers = []
for li in layout.layer_indices():
    info = layout.get_info(li)
    layers.append((info.layer, info.datatype))

screenshot_b64 = ""
try:
    view = pya.LayoutView()
    view.show_layout(layout, True)
    view.zoom_fit()
    img_path = "{work}/screenshot.png"
    view.save_image(img_path, 800, 600)
    with open(img_path, "rb") as img_f:
        screenshot_b64 = base64.b64encode(img_f.read()).decode("ascii")
except Exception:
    pass

result = {{
    "success": True,
    "top_cell": cell_name,
    "cells": num_cells,
    "layers_visible": len(layers),
    "screenshot_base64": screenshot_b64,
    "bbox": None,
}}

with open(_output_path, "w") as f:
    json.dump(result, f)
"""
    return run_klayout_script(script)


@app.post("/tools/screenshot")
def tool_screenshot(req: dict):
    gds_path = _current_layout or req.get("gds_path", "")
    if not gds_path:
        return {"error": "No layout loaded. Use load-gds first."}

    width = req.get("width", 800)
    height = req.get("height", 600)
    cell_name = req.get("cell_name", "")
    work = WORK_DIR

    script = f"""
import pya
import json
import base64

{FIND_CELL_SNIPPET}

layout = pya.Layout()
layout.read("{gds_path}")
cell = _find_cell(layout, "{cell_name}")

screenshot_b64 = ""
try:
    view = pya.LayoutView()
    view.show_layout(layout, True)
    view.zoom_fit()
    img_path = "{work}/screenshot.png"
    view.save_image(img_path, {width}, {height})
    with open(img_path, "rb") as img_f:
        screenshot_b64 = base64.b64encode(img_f.read()).decode("ascii")
except Exception:
    pass

layers_count = 0
for li in layout.layer_indices():
    layers_count += 1

bbox = cell.bbox()
result = {{
    "success": True,
    "cell_name": cell.name,
    "layers_visible": layers_count,
    "screenshot_base64": screenshot_b64,
    "bbox": [bbox.left * layout.dbu, bbox.bottom * layout.dbu,
             bbox.right * layout.dbu, bbox.top * layout.dbu] if bbox else None,
}}

with open(_output_path, "w") as f:
    json.dump(result, f)
"""
    return run_klayout_script(script)


@app.post("/tools/draw_shapes")
def tool_draw_shapes(req: dict):
    gds_path = _current_layout
    if not gds_path:
        return {"error": "No layout loaded. Use load-gds first."}

    layer = req.get("layer", "met1")
    shapes = req.get("shapes", [])
    shapes_json = json.dumps(shapes)
    work = WORK_DIR

    script = f"""
import pya
import json
import base64

{FIND_CELL_SNIPPET}

layout = pya.Layout()
layout.read("{gds_path}")
cell = _find_cell(layout)
dbu = layout.dbu

LAYERS = {{
    "diff": (65, 20), "poly": (66, 20), "nwell": (64, 20),
    "li1": (67, 20), "li": (67, 20), "licon": (66, 44),
    "mcon": (67, 44), "met1": (68, 20), "via": (68, 44), "via1": (68, 44),
    "met2": (69, 20), "via2": (69, 44), "met3": (70, 20),
    "via3": (70, 44), "met4": (71, 20), "via4": (71, 44), "met5": (72, 20),
    "nsdm": (93, 44), "psdm": (94, 20), "tap": (65, 44),
}}

layer_key = "{layer}"
if layer_key in LAYERS:
    ln, dt = LAYERS[layer_key]
else:
    ln, dt = 68, 20

li = layout.layer(ln, dt)
shapes_data = json.loads('{shapes_json}')
count = 0

for s in shapes_data:
    stype = s.get("type", "rect")
    pts = s.get("points", [])
    if stype == "rect" and len(pts) >= 4:
        x1 = int(round(pts[0] / dbu))
        y1 = int(round(pts[1] / dbu))
        x2 = int(round(pts[2] / dbu))
        y2 = int(round(pts[3] / dbu))
        cell.shapes(li).insert(pya.Box(x1, y1, x2, y2))
        count += 1
    elif stype == "polygon" and len(pts) >= 6:
        points = [pya.Point(int(round(pts[i] / dbu)), int(round(pts[i+1] / dbu))) for i in range(0, len(pts), 2)]
        cell.shapes(li).insert(pya.Polygon(points))
        count += 1
    elif stype == "path" and len(pts) >= 4:
        w = int(round(s.get("width", 0.14) / dbu))
        points = [pya.Point(int(round(pts[i] / dbu)), int(round(pts[i+1] / dbu))) for i in range(0, len(pts), 2)]
        cell.shapes(li).insert(pya.Path(points, w))
        count += 1

layout.write("{gds_path}")

screenshot_b64 = ""
try:
    view = pya.LayoutView()
    view.show_layout(layout, True)
    view.zoom_fit()
    img_path = "{work}/screenshot.png"
    view.save_image(img_path, 800, 600)
    with open(img_path, "rb") as img_f:
        screenshot_b64 = base64.b64encode(img_f.read()).decode("ascii")
except Exception:
    pass

bbox = cell.bbox()
result = {{
    "success": True,
    "shapes_created": count,
    "cell_name": cell.name,
    "layers_visible": 0,
    "screenshot_base64": screenshot_b64,
    "bbox": [bbox.left * dbu, bbox.bottom * dbu, bbox.right * dbu, bbox.top * dbu] if bbox else None,
}}

with open(_output_path, "w") as f:
    json.dump(result, f)
"""
    return run_klayout_script(script)


@app.post("/tools/drc_check")
def tool_drc_check(req: dict):
    gds_path = _current_layout
    if not gds_path:
        return {"error": "No layout loaded. Use load-gds first."}

    rules_filter = req.get("rules_filter", "")
    work = WORK_DIR

    script = f"""
import pya
import json
import base64

{FIND_CELL_SNIPPET}

layout = pya.Layout()
layout.read("{gds_path}")
cell = _find_cell(layout)
dbu = layout.dbu

LAYERS = {{
    "diff": (65, 20), "poly": (66, 20), "nwell": (64, 20),
    "li1": (67, 20), "mcon": (67, 44), "met1": (68, 20),
    "via": (68, 44), "met2": (69, 20), "via2": (69, 44), "met3": (70, 20),
}}

RULES = {{
    "m1.1": {{"layer": "met1", "check": "width", "value": 0.14}},
    "m1.2": {{"layer": "met1", "check": "space", "value": 0.14}},
    "m2.1": {{"layer": "met2", "check": "width", "value": 0.14}},
    "m2.2": {{"layer": "met2", "check": "space", "value": 0.14}},
    "poly.1a": {{"layer": "poly", "check": "width", "value": 0.15}},
    "poly.2": {{"layer": "poly", "check": "space", "value": 0.21}},
    "li.1": {{"layer": "li1", "check": "width", "value": 0.17}},
    "li.3": {{"layer": "li1", "check": "space", "value": 0.17}},
    "difftap.1": {{"layer": "diff", "check": "width", "value": 0.15}},
    "difftap.3": {{"layer": "diff", "check": "space", "value": 0.27}},
    "nwell.1": {{"layer": "nwell", "check": "width", "value": 0.84}},
    "nwell.2": {{"layer": "nwell", "check": "space", "value": 1.27}},
}}

violations = []
rules_checked = 0
rules_filter = "{rules_filter}"

for rule_id, rule in RULES.items():
    if rules_filter and not rule_id.startswith(rules_filter):
        continue
    layer_key = rule["layer"]
    if layer_key not in LAYERS:
        continue
    ln, dt = LAYERS[layer_key]
    li = None
    for idx in layout.layer_indices():
        info = layout.get_info(idx)
        if info.layer == ln and info.datatype == dt:
            li = idx
            break
    if li is None:
        continue

    region = pya.Region(cell.begin_shapes_rec(li))
    if region.is_empty():
        continue

    rules_checked += 1
    min_val_dbu = int(round(rule["value"] / dbu))

    if rule["check"] == "width":
        errs = region.width_check(min_val_dbu)
        for ep in errs:
            e1 = ep.first
            e2 = ep.second
            violations.append({{
                "rule_id": rule_id,
                "layer": layer_key,
                "message": "Width violation",
                "value": round(ep.distance() * dbu, 4),
                "required": rule["value"],
                "bbox": [e1.p1.x * dbu, e1.p1.y * dbu, e2.p2.x * dbu, e2.p2.y * dbu],
            }})
    elif rule["check"] == "space":
        errs = region.space_check(min_val_dbu)
        for ep in errs:
            e1 = ep.first
            e2 = ep.second
            violations.append({{
                "rule_id": rule_id,
                "layer": layer_key,
                "message": "Spacing violation",
                "value": round(ep.distance() * dbu, 4),
                "required": rule["value"],
                "bbox": [e1.p1.x * dbu, e1.p1.y * dbu, e2.p2.x * dbu, e2.p2.y * dbu],
            }})

violations = violations[:100]

screenshot_b64 = ""
try:
    view = pya.LayoutView()
    view.show_layout(layout, True)
    view.zoom_fit()
    img_path = "{work}/drc_screenshot.png"
    view.save_image(img_path, 800, 600)
    with open(img_path, "rb") as img_f:
        screenshot_b64 = base64.b64encode(img_f.read()).decode("ascii")
except Exception:
    pass

result = {{
    "success": True,
    "total_violations": len(violations),
    "rules_checked": rules_checked,
    "cell_name": cell.name,
    "violations": violations,
    "screenshot_base64": screenshot_b64,
}}

with open(_output_path, "w") as f:
    json.dump(result, f)
"""
    return run_klayout_script(script)


@app.post("/tools/lvs_debug")
def tool_lvs_debug(req: dict):
    return {
        "success": True,
        "mismatches": {"circuits": [], "nets": [], "devices": []},
        "note": "LVS requires a loaded LVS database.",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
