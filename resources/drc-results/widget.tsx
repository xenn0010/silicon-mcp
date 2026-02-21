import { McpUseProvider, useWidget, type WidgetMetadata } from "mcp-use/react";
import { z } from "zod";
import "../styles.css";

const propSchema = z.object({
  violations: z.array(z.object({
    rule_id: z.string().optional(),
    layer: z.string().optional(),
    metal_layer: z.string().optional(),
    bbox: z.array(z.number()).optional(),
    gate_bbox: z.array(z.number()).optional(),
    message: z.string().optional(),
    ratio: z.number().optional(),
    value: z.number().optional(),
    required: z.number().optional(),
  })),
  total_violations: z.number(),
  rules_checked: z.number(),
  cell_name: z.string(),
  screenshot: z.string().nullable(),
});

type Props = z.infer<typeof propSchema>;

export const widgetMetadata: WidgetMetadata = {
  description: "DRC results with violations list",
  props: propSchema,
  exposeAsTool: false,
  metadata: { prefersBorder: false, invoking: "Running DRC...", invoked: "DRC complete" },
};

export default function DrcResults() {
  const { props, isPending, sendFollowUpMessage } = useWidget<Props>();

  if (isPending) {
    return (
      <McpUseProvider autoSize>
        <div className="p-6 bg-gray-900 rounded-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-gray-700 animate-pulse" />
            <div className="h-6 w-32 bg-gray-700 rounded animate-pulse" />
          </div>
          <div className="space-y-2">
            {[1, 2, 3].map(i => <div key={i} className="h-12 bg-gray-800 rounded animate-pulse" />)}
          </div>
        </div>
      </McpUseProvider>
    );
  }

  const { violations, total_violations, rules_checked, cell_name, screenshot } = props;
  const isClean = total_violations === 0;

  return (
    <McpUseProvider autoSize>
      <div className="bg-gray-900 text-white rounded-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-3">
          <div className="flex items-center gap-3 mb-2">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${isClean ? "bg-green-500/20" : "bg-red-500/20"}`}>
              {isClean ? "\u2713" : "\u2717"}
            </div>
            <div>
              <h2 className="text-lg font-bold">{isClean ? "DRC Clean" : `${total_violations} Violations`}</h2>
              <div className="text-xs text-gray-500">{cell_name} | {rules_checked} rules checked</div>
            </div>
          </div>
        </div>

        {screenshot && (
          <div className="px-4 pb-2">
            <img src={`data:image/png;base64,${screenshot}`} alt="DRC" className="w-full rounded-lg border border-gray-700" />
          </div>
        )}

        {violations.length > 0 && (
          <div className="px-4 pb-4">
            <div className="max-h-64 overflow-y-auto space-y-1">
              {violations.slice(0, 50).map((v, i) => (
                <div key={i} className="flex items-center gap-2 px-3 py-2 bg-gray-800/50 rounded-lg text-sm">
                  <span className="text-red-400 font-mono font-bold text-xs w-16">{v.rule_id || v.metal_layer || "?"}</span>
                  <span className="flex-1 text-gray-300 text-xs">{v.message || `${v.layer || v.metal_layer || ""} violation`}</span>
                  {v.value !== undefined && v.required !== undefined && (
                    <span className="text-xs text-gray-500 font-mono">{v.value.toFixed(3)} / {v.required.toFixed(3)} um</span>
                  )}
                  {v.ratio !== undefined && (
                    <span className="text-xs text-gray-500 font-mono">ratio: {v.ratio.toFixed(1)}</span>
                  )}
                </div>
              ))}
              {violations.length > 50 && (
                <div className="text-center text-gray-500 text-xs py-2">...and {violations.length - 50} more</div>
              )}
            </div>
          </div>
        )}

        <div className="px-6 pb-4 flex gap-2">
          {!isClean && (
            <button
              onClick={() => sendFollowUpMessage(`Help me fix the ${total_violations} DRC violations in ${cell_name}. What should I change?`)}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors cursor-pointer"
            >
              How to fix these?
            </button>
          )}
          {isClean && (
            <button
              onClick={() => sendFollowUpMessage(`DRC is clean on ${cell_name}. What should I verify next before tape-out?`)}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-green-500/20 text-green-400 hover:bg-green-500/30 transition-colors cursor-pointer"
            >
              What's next?
            </button>
          )}
        </div>
      </div>
    </McpUseProvider>
  );
}
