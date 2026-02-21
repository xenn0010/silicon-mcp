import { McpUseProvider, useWidget, type WidgetMetadata } from "mcp-use/react";
import { z } from "zod";
import { useState } from "react";
import "../styles.css";

const propSchema = z.object({
  stack: z.array(z.object({
    name: z.string(),
    key: z.string(),
    z_bottom: z.number(),
    z_top: z.number(),
    color: z.string(),
  })),
  highlights: z.array(z.string()),
  pdk: z.string(),
});

type Props = z.infer<typeof propSchema>;

export const widgetMetadata: WidgetMetadata = {
  description: "Interactive 3D cross-section view of the chip process stack",
  props: propSchema,
  exposeAsTool: false,
  metadata: { prefersBorder: false, invoking: "Rendering cross-section...", invoked: "Cross-section ready" },
};

export default function CrossSectionViewer() {
  const { props, isPending, sendFollowUpMessage } = useWidget<Props>();
  const [hoveredLayer, setHoveredLayer] = useState<string | null>(null);

  if (isPending) {
    return (
      <McpUseProvider autoSize>
        <div className="p-6 bg-gray-900 rounded-2xl">
          <div className="h-6 w-64 bg-gray-700 rounded animate-pulse mb-4" />
          <div className="h-64 bg-gray-800 rounded animate-pulse" />
        </div>
      </McpUseProvider>
    );
  }

  const { stack, highlights, pdk } = props;
  const totalHeight = Math.max(...stack.map(l => l.z_top)) - Math.min(...stack.map(l => l.z_bottom));
  const svgHeight = 500;
  const svgWidth = 400;
  const margin = { top: 30, bottom: 30, left: 120, right: 60 };
  const drawWidth = svgWidth - margin.left - margin.right;
  const drawHeight = svgHeight - margin.top - margin.bottom;
  const minZ = Math.min(...stack.map(l => l.z_bottom));

  const yScale = (z: number) => margin.top + drawHeight - ((z - minZ) / totalHeight) * drawHeight;

  return (
    <McpUseProvider autoSize>
      <div className="bg-gray-900 text-white rounded-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-2">
          <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">{pdk.toUpperCase()} Process</div>
          <h2 className="text-lg font-bold">Cross-Section View</h2>
          <div className="text-xs text-gray-500">{stack.length} layers, {totalHeight.toFixed(2)}um total thickness</div>
        </div>

        <div className="px-4 pb-4 flex justify-center">
          <svg width={svgWidth} height={svgHeight} className="overflow-visible">
            {/* Background */}
            <rect x={margin.left} y={margin.top} width={drawWidth} height={drawHeight} fill="#1a1a2e" rx="4" />

            {/* Layers */}
            {stack.map((layer) => {
              const y1 = yScale(layer.z_top);
              const y2 = yScale(layer.z_bottom);
              const h = y2 - y1;
              const isHighlighted = highlights.includes(layer.key);
              const isHovered = hoveredLayer === layer.key;
              const opacity = isHighlighted || isHovered ? 1 : highlights.length > 0 ? 0.4 : 0.85;

              return (
                <g key={layer.key}
                   onMouseEnter={() => setHoveredLayer(layer.key)}
                   onMouseLeave={() => setHoveredLayer(null)}
                   style={{ cursor: "pointer" }}>
                  {/* Layer rectangle */}
                  <rect
                    x={margin.left + 2}
                    y={y1}
                    width={drawWidth - 4}
                    height={Math.max(h, 2)}
                    fill={layer.color}
                    opacity={opacity}
                    stroke={isHovered ? "#fff" : "none"}
                    strokeWidth={isHovered ? 2 : 0}
                    rx="2"
                  />
                  {/* Layer label */}
                  <text
                    x={margin.left - 8}
                    y={y1 + h / 2 + 4}
                    textAnchor="end"
                    fill={isHovered ? "#fff" : "#9CA3AF"}
                    fontSize="11"
                    fontFamily="monospace"
                  >
                    {layer.name}
                  </text>
                  {/* Thickness label */}
                  <text
                    x={margin.left + drawWidth + 8}
                    y={y1 + h / 2 + 4}
                    textAnchor="start"
                    fill="#6B7280"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {(layer.z_top - layer.z_bottom).toFixed(2)}um
                  </text>
                </g>
              );
            })}

            {/* Z-axis labels */}
            {[0, 1, 2, 3, 4, 5, 6].map(z => (
              <g key={z}>
                <line x1={margin.left - 2} y1={yScale(z)} x2={margin.left} y2={yScale(z)} stroke="#4B5563" />
                <text x={margin.left - 30} y={yScale(z) + 3} fill="#6B7280" fontSize="9" textAnchor="end" fontFamily="monospace">
                  {z}um
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* Hovered layer info */}
        {hoveredLayer && (
          <div className="px-6 pb-4">
            <div className="bg-gray-800 rounded-lg p-3 flex items-center justify-between">
              <div>
                <span className="font-mono text-blue-400 font-bold">
                  {stack.find(l => l.key === hoveredLayer)?.name}
                </span>
                <span className="text-gray-400 text-sm ml-2">
                  ({hoveredLayer})
                </span>
              </div>
              <button
                onClick={() => sendFollowUpMessage(`Tell me about the ${hoveredLayer} layer in sky130 - what are its design rules and typical usage?`)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors cursor-pointer"
              >
                Ask about {hoveredLayer}
              </button>
            </div>
          </div>
        )}
      </div>
    </McpUseProvider>
  );
}
