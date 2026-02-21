import { McpUseProvider, useWidget, type WidgetMetadata } from "mcp-use/react";
import { z } from "zod";
import "../styles.css";

const propSchema = z.object({
  entries: z.array(z.object({
    layer: z.string(),
    max_ratio: z.number(),
    type: z.string(),
  })),
  pdk: z.string(),
});

type Props = z.infer<typeof propSchema>;

export const widgetMetadata: WidgetMetadata = {
  description: "Antenna ratio limits table",
  props: propSchema,
  exposeAsTool: false,
  metadata: { prefersBorder: false, invoking: "Loading...", invoked: "Loaded" },
};

export default function AntennaTable() {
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

  const { entries, pdk } = props;

  const barMax = Math.max(...entries.map(e => e.max_ratio));

  return (
    <McpUseProvider autoSize>
      <div className="bg-gray-900 text-white rounded-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-3">
          <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">{pdk.toUpperCase()} Foundry Rules</div>
          <h2 className="text-lg font-bold">Antenna Ratio Limits</h2>
        </div>

        <div className="px-4 pb-4 space-y-2">
          {entries.map((e) => (
            <div key={e.layer} className="flex items-center gap-3 px-2">
              <span className="w-14 font-mono text-sm text-blue-400 font-semibold">{e.layer}</span>
              <div className="flex-1 h-6 bg-gray-800 rounded-full overflow-hidden relative">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max((e.max_ratio / barMax) * 100, 3)}%`,
                    backgroundColor: e.max_ratio > 100 ? "#F59E0B" : e.max_ratio > 10 ? "#3B82F6" : "#6B7280",
                  }}
                />
                <span className="absolute right-2 top-0.5 text-xs text-gray-300 font-mono">{e.max_ratio}</span>
              </div>
              <span className="text-xs text-gray-500 w-28">{e.type.replace("_", " ")}</span>
            </div>
          ))}
        </div>

        <div className="px-6 pb-4">
          <button
            onClick={() => sendFollowUpMessage("How do I fix antenna violations in my sky130 layout? What are the common mitigation strategies?")}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 transition-colors cursor-pointer"
          >
            How to fix antenna violations?
          </button>
        </div>
      </div>
    </McpUseProvider>
  );
}
