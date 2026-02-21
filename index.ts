import { MCPServer, text, object, widget, error } from "mcp-use/server";
import { z } from "zod";

const server = new MCPServer({
  name: "silicon-eda",
  title: "Silicon EDA",
  version: "1.0.0",
  description: "Design and verify chips from ChatGPT/Claude. DRC, LVS, 3D cross-section, layout editing with full sky130 PDK support.",
  baseUrl: process.env.MCP_URL || "http://localhost:3000",
  favicon: "favicon.ico",
  websiteUrl: "https://zyphar.com",
  icons: [
    { src: "icon.svg", mimeType: "image/svg+xml", sizes: ["512x512"] },
  ],
});

const EDA_BACKEND = process.env.EDA_BACKEND_URL || "http://localhost:8000";

async function callBackend(toolName: string, params: Record<string, unknown>): Promise<any> {
  const resp = await fetch(`${EDA_BACKEND}/tools/${toolName}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!resp.ok) {
    throw new Error(`Backend error: ${resp.status} ${resp.statusText}`);
  }
  return resp.json();
}

// ---------------------------------------------------------------------------
// Embedded PDK data (no backend needed for queries)
// ---------------------------------------------------------------------------
const SKY130_RULES: Record<string, { value: number; desc: string; unit: string; flags: string }> = {
  "m1.1": { value: 0.14, desc: "Width of metal1", unit: "um", flags: "" },
  "m1.2": { value: 0.14, desc: "Spacing of metal1 to metal1", unit: "um", flags: "" },
  "m1.4": { value: 0.03, desc: "Enclosure of mcon by met1", unit: "um", flags: "P" },
  "m1.6": { value: 0.083, desc: "Min area of metal1", unit: "um2", flags: "" },
  "m2.1": { value: 0.14, desc: "Width of metal2", unit: "um", flags: "" },
  "m2.2": { value: 0.14, desc: "Spacing of metal2 to metal2", unit: "um", flags: "" },
  "m2.4": { value: 0.055, desc: "Enclosure of via by met2", unit: "um", flags: "P AL" },
  "m3.1": { value: 0.3, desc: "Width of metal3", unit: "um", flags: "" },
  "m3.2": { value: 0.3, desc: "Spacing of metal3 to metal3", unit: "um", flags: "" },
  "m4.1": { value: 0.3, desc: "Width of metal4", unit: "um", flags: "" },
  "m5.1": { value: 1.6, desc: "Width of metal5", unit: "um", flags: "" },
  "poly.1a": { value: 0.15, desc: "Width of poly", unit: "um", flags: "P" },
  "poly.2": { value: 0.21, desc: "Spacing of poly to poly", unit: "um", flags: "P" },
  "poly.7": { value: 0.13, desc: "Min extension of poly beyond diffusion", unit: "um", flags: "P" },
  "difftap.1": { value: 0.15, desc: "Width of diff or tap", unit: "um", flags: "P" },
  "difftap.3": { value: 0.27, desc: "Spacing of diff to diff", unit: "um", flags: "" },
  "difftap.8": { value: 0.18, desc: "Enclosure of p+ diff by nwell", unit: "um", flags: "DE NE P" },
  "difftap.9": { value: 0.34, desc: "Spacing of n+ diff to nwell", unit: "um", flags: "DE NE P" },
  "nwell.1": { value: 0.84, desc: "Min width of nwell", unit: "um", flags: "P" },
  "nwell.2": { value: 1.27, desc: "Min spacing of nwell to nwell", unit: "um", flags: "P" },
  "li.1": { value: 0.17, desc: "Width of li1", unit: "um", flags: "P" },
  "li.3": { value: 0.17, desc: "Spacing of li1", unit: "um", flags: "P" },
  "li.5": { value: 0.08, desc: "Enclosure of licon by li", unit: "um", flags: "P" },
  "licon.1": { value: 0.17, desc: "Width of licon", unit: "um", flags: "" },
  "licon.2": { value: 0.17, desc: "Spacing of licon", unit: "um", flags: "" },
  "ct.1": { value: 0.17, desc: "Min and max L and W of mcon", unit: "um", flags: "DNF" },
  "ct.2": { value: 0.19, desc: "Spacing of mcon to mcon", unit: "um", flags: "DNF" },
  "via.1a": { value: 0.15, desc: "Width of via", unit: "um", flags: "P AL" },
  "via.2": { value: 0.17, desc: "Spacing of via to via", unit: "um", flags: "P AL" },
  "via.4a": { value: 0.055, desc: "Enclosure of via by met1", unit: "um", flags: "" },
  "via2.1a": { value: 0.2, desc: "Width of via2", unit: "um", flags: "" },
  "via2.2": { value: 0.2, desc: "Spacing of via2 to via2", unit: "um", flags: "" },
  "via3.1": { value: 0.2, desc: "Width of via3", unit: "um", flags: "" },
  "via4.1": { value: 0.8, desc: "Width of via4", unit: "um", flags: "" },
  "dnwell.2": { value: 3.0, desc: "Min width of deep nwell", unit: "um", flags: "" },
  "dnwell.3": { value: 6.3, desc: "Min spacing between deep nwells", unit: "um", flags: "" },
};

const SKY130_STACK = [
  { name: "Substrate", key: "sub", z_bottom: -0.5, z_top: 0, color: "#8B7355" },
  { name: "Diffusion", key: "diff", z_bottom: 0, z_top: 0.12, color: "#40C040" },
  { name: "Poly", key: "poly", z_bottom: 0.12, z_top: 0.30, color: "#CC3333" },
  { name: "LiCon", key: "licon", z_bottom: 0.30, z_top: 0.40, color: "#808080" },
  { name: "Li1", key: "li", z_bottom: 0.40, z_top: 0.50, color: "#60A0D0" },
  { name: "MCon", key: "mcon", z_bottom: 0.50, z_top: 0.77, color: "#808080" },
  { name: "Metal1", key: "met1", z_bottom: 0.77, z_top: 1.13, color: "#3388FF" },
  { name: "Via1", key: "via1", z_bottom: 1.13, z_top: 1.40, color: "#606060" },
  { name: "Metal2", key: "met2", z_bottom: 1.40, z_top: 1.76, color: "#FF6633" },
  { name: "Via2", key: "via2", z_bottom: 1.76, z_top: 2.18, color: "#606060" },
  { name: "Metal3", key: "met3", z_bottom: 2.18, z_top: 3.025, color: "#33CC66" },
  { name: "Via3", key: "via3", z_bottom: 3.025, z_top: 3.445, color: "#606060" },
  { name: "Metal4", key: "met4", z_bottom: 3.445, z_top: 4.29, color: "#CC33FF" },
  { name: "Via4", key: "via4", z_bottom: 4.29, z_top: 4.79, color: "#606060" },
  { name: "Metal5", key: "met5", z_bottom: 4.79, z_top: 6.05, color: "#FFCC33" },
];

const SKY130_ANTENNA: Record<string, { max_ratio: number; type: string }> = {
  poly: { max_ratio: 50, type: "perimeter_area" },
  licon: { max_ratio: 3, type: "area" },
  li: { max_ratio: 75, type: "perimeter_area" },
  mcon: { max_ratio: 3, type: "area" },
  met1: { max_ratio: 400, type: "perimeter_area" },
  via: { max_ratio: 6, type: "area" },
  met2: { max_ratio: 400, type: "perimeter_area" },
  met3: { max_ratio: 400, type: "perimeter_area" },
  pad: { max_ratio: 6, type: "area" },
};

// ---------------------------------------------------------------------------
// Tool 1: Design Rule Query (local)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "design-rule-query",
    description: "Query sky130 PDK design rules by keyword or exact rule ID. Returns matching rules with values and descriptions. Examples: 'm1.1', 'metal1 width', 'poly spacing', 'via2'.",
    schema: z.object({
      query: z.string().describe("Search keywords or exact rule ID (e.g. 'm1.1', 'metal1 width')"),
    }),
    annotations: { readOnlyHint: true },
    widget: {
      name: "rule-query-result",
      invoking: "Searching design rules...",
      invoked: "Rules loaded",
    },
  },
  async ({ query }) => {
    const q = query.toLowerCase().trim();
    if (SKY130_RULES[q]) {
      const r = SKY130_RULES[q];
      return widget({
        props: {
          query,
          rules: [{ id: q, value: r.value, unit: r.unit, desc: r.desc, flags: r.flags }],
          total: Object.keys(SKY130_RULES).length,
          exact: true,
        },
        output: text(`${q}: ${r.value} ${r.unit} - ${r.desc}`),
      });
    }
    const aliases: Record<string, string> = {
      metal1: "m1", metal2: "m2", metal3: "m3", metal4: "m4", metal5: "m5",
      polysilicon: "poly", diffusion: "diff",
    };
    const tokens = q.split(/[\s_\-/]+/).map(t => aliases[t] || t).filter(Boolean);
    const scored: Array<{ id: string; score: number; value: number; unit: string; desc: string; flags: string }> = [];
    for (const [id, r] of Object.entries(SKY130_RULES)) {
      let score = 0;
      for (const tok of tokens) {
        if (id === tok) score += 5;
        else if (id.startsWith(tok + ".")) score += 3;
        else if (id.includes(tok)) score += 2;
        else if (r.desc.toLowerCase().includes(tok)) score += 1;
      }
      if (score > 0) scored.push({ id, score, value: r.value, unit: r.unit, desc: r.desc, flags: r.flags });
    }
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 20);
    return widget({
      props: { query, rules: top, total: Object.keys(SKY130_RULES).length, exact: false },
      output: text(`Found ${top.length} rules matching "${query}"`),
    });
  }
);

// ---------------------------------------------------------------------------
// Tool 2: Cross-Section Viewer (local)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "cross-section",
    description: "Show the sky130 process cross-section with all 15 layers from substrate to metal5. Real layer thicknesses from foundry data.",
    schema: z.object({
      highlight_layers: z.array(z.string()).optional().describe("Layer keys to highlight (e.g. ['met1', 'via1', 'met2'])"),
    }),
    annotations: { readOnlyHint: true },
    widget: {
      name: "cross-section-viewer",
      invoking: "Rendering cross-section...",
      invoked: "Cross-section ready",
    },
  },
  async ({ highlight_layers }) => {
    return widget({
      props: { stack: SKY130_STACK, highlights: highlight_layers || [], pdk: "sky130" },
      output: text(`Sky130 cross-section: ${SKY130_STACK.length} layers, substrate to metal5 (6.05um total)`),
    });
  }
);

// ---------------------------------------------------------------------------
// Tool 3: Antenna Ratios (local)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "antenna-ratios",
    description: "Show antenna ratio limits for all sky130 metal layers from the foundry antenna rule table.",
    schema: z.object({}),
    annotations: { readOnlyHint: true },
    widget: {
      name: "antenna-table",
      invoking: "Loading antenna ratios...",
      invoked: "Antenna ratios loaded",
    },
  },
  async () => {
    const entries = Object.entries(SKY130_ANTENNA).map(([layer, data]) => ({
      layer, max_ratio: data.max_ratio, type: data.type,
    }));
    return widget({
      props: { entries, pdk: "sky130" },
      output: text(`Sky130 antenna ratios for ${entries.length} layers`),
    });
  }
);

// ---------------------------------------------------------------------------
// Tool 4: DRC Check (backend)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "drc-check",
    description: "Run Design Rule Check on loaded GDSII layout using real sky130 foundry rules. Returns violations with locations.",
    schema: z.object({
      cell_name: z.string().optional().describe("Cell to check (top cell if omitted)"),
      rules_filter: z.string().optional().describe("Only check rules matching this prefix (e.g. 'm1')"),
    }),
    widget: { name: "drc-results", invoking: "Running DRC...", invoked: "DRC complete" },
  },
  async ({ cell_name, rules_filter }) => {
    try {
      const result = await callBackend("drc_check", { cell_name: cell_name || "", rules_filter: rules_filter || "" });
      return widget({
        props: {
          violations: result.violations || [],
          total_violations: result.total_violations || 0,
          rules_checked: result.rules_checked || 0,
          cell_name: result.cell_name || "top",
          screenshot: result.screenshot_base64 || null,
        },
        output: text(result.total_violations > 0
          ? `DRC: ${result.total_violations} violations in ${result.rules_checked} rules`
          : `DRC clean: 0 violations`),
      });
    } catch (err) {
      return error(`DRC failed: ${err instanceof Error ? err.message : "Backend unreachable"}`);
    }
  }
);

// ---------------------------------------------------------------------------
// Tool 5: LVS Check (backend)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "lvs-check",
    description: "Run Layout vs Schematic comparison. Reports mismatched circuits, nets, and devices.",
    schema: z.object({
      netlist_path: z.string().optional().describe("Path to reference netlist on server"),
    }),
    widget: { name: "lvs-results", invoking: "Running LVS...", invoked: "LVS complete" },
  },
  async ({ netlist_path }) => {
    try {
      const result = await callBackend("lvs_debug", { lvs_report_path: netlist_path || "" });
      const m = result.mismatches || { circuits: [], nets: [], devices: [] };
      const total = (m.circuits?.length || 0) + (m.nets?.length || 0) + (m.devices?.length || 0);
      return widget({
        props: { mismatches: m, total_mismatches: total, status: result.success ? "complete" : "error" },
        output: text(`LVS: ${total} total mismatches`),
      });
    } catch (err) {
      return error(`LVS failed: ${err instanceof Error ? err.message : "Backend unreachable"}`);
    }
  }
);

// ---------------------------------------------------------------------------
// Tool 6: Layout Screenshot (backend)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "layout-screenshot",
    description: "Render a screenshot of the current chip layout showing all visible layers.",
    schema: z.object({
      cell_name: z.string().optional().describe("Cell to render (top cell if omitted)"),
      width: z.number().optional().describe("Image width pixels (default 800)"),
      height: z.number().optional().describe("Image height pixels (default 600)"),
    }),
    widget: { name: "layout-viewer", invoking: "Rendering layout...", invoked: "Layout rendered" },
  },
  async ({ cell_name, width, height }) => {
    try {
      const result = await callBackend("screenshot", { cell_name: cell_name || "", width: width || 800, height: height || 600 });
      return widget({
        props: { image_base64: result.screenshot_base64 || "", cell_name: result.cell_name || "top", layers_visible: result.layers_visible || 0, bbox: result.bbox || null },
        output: text(`Layout: ${result.cell_name || "top"}, ${result.layers_visible || 0} layers`),
      });
    } catch (err) {
      return error(`Screenshot failed: ${err instanceof Error ? err.message : "Backend unreachable"}`);
    }
  }
);

// ---------------------------------------------------------------------------
// Tool 7: Draw Shapes (backend)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "draw-shapes",
    description: "Draw geometric shapes on layout layers. Create rectangles, polygons, paths for transistors, routing, pads.",
    schema: z.object({
      layer: z.string().describe("Layer name (e.g. 'met1', 'poly', 'diff')"),
      shapes: z.array(z.object({
        type: z.enum(["rect", "polygon", "path"]).describe("Shape type"),
        points: z.array(z.number()).describe("Coords in um: [x1,y1,x2,y2] for rect"),
        width: z.number().optional().describe("Path width in um"),
      })).describe("Shapes to draw"),
      cell_name: z.string().optional().describe("Target cell"),
    }),
    widget: { name: "layout-viewer", invoking: "Drawing shapes...", invoked: "Shapes created" },
  },
  async ({ layer, shapes, cell_name }) => {
    try {
      const result = await callBackend("draw_shapes", { layer, shapes, cell_name: cell_name || "" });
      return widget({
        props: { image_base64: result.screenshot_base64 || "", cell_name: result.cell_name || "top", layers_visible: result.layers_visible || 0, bbox: result.bbox || null },
        output: text(`Drew ${shapes.length} shapes on ${layer}`),
      });
    } catch (err) {
      return error(`Draw failed: ${err instanceof Error ? err.message : "Backend unreachable"}`);
    }
  }
);

// ---------------------------------------------------------------------------
// Tool 8: Load GDSII (backend)
// ---------------------------------------------------------------------------
server.tool(
  {
    name: "load-gds",
    description: "Load a GDSII file into the layout editor for viewing and verification.",
    schema: z.object({
      path: z.string().describe("Path or URL to GDSII file on the server"),
    }),
    widget: { name: "layout-viewer", invoking: "Loading GDSII...", invoked: "Layout loaded" },
  },
  async ({ path }) => {
    try {
      const result = await callBackend("load_gds", { path });
      return widget({
        props: { image_base64: result.screenshot_base64 || "", cell_name: result.top_cell || "top", layers_visible: result.layers_visible || 0, bbox: result.bbox || null },
        output: text(`Loaded: ${result.cells || 0} cells, ${result.layers_visible || 0} layers`),
      });
    } catch (err) {
      return error(`Load failed: ${err instanceof Error ? err.message : "Backend unreachable"}`);
    }
  }
);

server.listen().then(() => {
  console.log("Silicon EDA server running");
});
