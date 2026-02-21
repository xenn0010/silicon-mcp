import { McpUseProvider, useWidget, type WidgetMetadata } from "mcp-use/react";
import { z } from "zod";
import "../styles.css";

const mismatchSchema = z.object({
  circuits: z.array(z.object({ layout: z.string().optional(), schematic: z.string().optional(), status: z.string().optional() })),
  nets: z.array(z.object({ layout: z.string().optional(), schematic: z.string().optional(), status: z.string().optional() })),
  devices: z.array(z.object({ layout: z.string().optional(), schematic: z.string().optional(), status: z.string().optional() })),
});

const propSchema = z.object({
  mismatches: mismatchSchema,
  total_mismatches: z.number(),
  status: z.string(),
});

type Props = z.infer<typeof propSchema>;

export const widgetMetadata: WidgetMetadata = {
  description: "LVS comparison results",
  props: propSchema,
  exposeAsTool: false,
  metadata: { prefersBorder: false, invoking: "Running LVS...", invoked: "LVS complete" },
};

export default function LvsResults() {
  const { props, isPending, sendFollowUpMessage } = useWidget<Props>();

  if (isPending) {
    return (
      <McpUseProvider autoSize>
        <div className="p-6 bg-gray-900 rounded-2xl">
          <div className="h-48 bg-gray-800 rounded animate-pulse" />
        </div>
      </McpUseProvider>
    );
  }

  const { mismatches, total_mismatches, status } = props;
  const isClean = total_mismatches === 0 && status === "complete";

  const sections = [
    { label: "Circuits", items: mismatches.circuits, color: "text-purple-400" },
    { label: "Nets", items: mismatches.nets, color: "text-orange-400" },
    { label: "Devices", items: mismatches.devices, color: "text-red-400" },
  ];

  return (
    <McpUseProvider autoSize>
      <div className="bg-gray-900 text-white rounded-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-3">
          <div className="flex items-center gap-3 mb-2">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${isClean ? "bg-green-500/20" : "bg-red-500/20"}`}>
              {isClean ? "\u2713" : "\u2717"}
            </div>
            <div>
              <h2 className="text-lg font-bold">{isClean ? "LVS Clean" : `${total_mismatches} Mismatches`}</h2>
              <div className="text-xs text-gray-500">Layout vs Schematic</div>
            </div>
          </div>

          {!isClean && (
            <div className="flex gap-4 mt-3">
              {sections.map(s => (
                <div key={s.label} className="text-center">
                  <div className={`text-2xl font-bold ${s.items.length > 0 ? s.color : "text-green-400"}`}>{s.items.length}</div>
                  <div className="text-xs text-gray-500">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {!isClean && (
          <div className="px-4 pb-4 space-y-3">
            {sections.filter(s => s.items.length > 0).map(s => (
              <div key={s.label}>
                <div className={`text-xs font-semibold uppercase ${s.color} mb-1 px-2`}>{s.label} ({s.items.length})</div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {s.items.map((item, i) => (
                    <div key={i} className="flex items-center gap-2 px-3 py-1.5 bg-gray-800/50 rounded text-xs">
                      <span className="text-gray-300">{item.layout || "?"}</span>
                      <span className="text-gray-600">vs</span>
                      <span className="text-gray-300">{item.schematic || "?"}</span>
                      {item.status && <span className="ml-auto text-gray-500">{item.status}</span>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="px-6 pb-4">
          <button
            onClick={() => sendFollowUpMessage(isClean
              ? "LVS is clean. What verification steps remain before tape-out?"
              : `I have ${total_mismatches} LVS mismatches. Help me debug them.`
            )}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors cursor-pointer"
          >
            {isClean ? "What's next?" : "Help debug mismatches"}
          </button>
        </div>
      </div>
    </McpUseProvider>
  );
}
