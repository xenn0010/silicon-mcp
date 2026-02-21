import { McpUseProvider, useWidget, type WidgetMetadata } from "mcp-use/react";
import { z } from "zod";
import "../styles.css";

const propSchema = z.object({
  query: z.string(),
  rules: z.array(z.object({
    id: z.string(),
    value: z.number(),
    unit: z.string(),
    desc: z.string(),
    flags: z.string(),
  })),
  total: z.number(),
  exact: z.boolean(),
});

type Props = z.infer<typeof propSchema>;

export const widgetMetadata: WidgetMetadata = {
  description: "Display PDK design rule query results",
  props: propSchema,
  exposeAsTool: false,
  metadata: { prefersBorder: false, invoking: "Searching rules...", invoked: "Rules loaded" },
};

export default function RuleQueryResult() {
  const { props, isPending, sendFollowUpMessage } = useWidget<Props>();

  if (isPending) {
    return (
      <McpUseProvider autoSize>
        <div className="p-6 bg-gray-900 rounded-2xl">
          <div className="h-6 w-48 bg-gray-700 rounded animate-pulse mb-4" />
          <div className="space-y-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-10 bg-gray-800 rounded animate-pulse" />
            ))}
          </div>
        </div>
      </McpUseProvider>
    );
  }

  const { query, rules, total, exact } = props;

  return (
    <McpUseProvider autoSize>
      <div className="bg-gray-900 text-white rounded-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-3">
          <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">Sky130 PDK Rules</div>
          <h2 className="text-lg font-bold">
            {exact ? `Rule: ${query}` : `"${query}" - ${rules.length} matches`}
          </h2>
          <div className="text-xs text-gray-500 mt-1">{total} total rules in PDK</div>
        </div>

        <div className="px-4 pb-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-400 text-xs uppercase border-b border-gray-700">
                <th className="text-left py-2 px-2">Rule ID</th>
                <th className="text-right py-2 px-2">Value</th>
                <th className="text-left py-2 px-2">Unit</th>
                <th className="text-left py-2 px-2">Description</th>
                <th className="text-left py-2 px-2">Flags</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className="border-b border-gray-800 hover:bg-gray-800/50">
                  <td className="py-2 px-2 font-mono text-blue-400 font-semibold">{r.id}</td>
                  <td className="py-2 px-2 text-right font-mono text-green-400">{r.value}</td>
                  <td className="py-2 px-2 text-gray-400">{r.unit}</td>
                  <td className="py-2 px-2 text-gray-300 text-xs">{r.desc}</td>
                  <td className="py-2 px-2">
                    {r.flags && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-gray-700 text-yellow-300">{r.flags}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {rules.length > 0 && (
            <button
              onClick={() => sendFollowUpMessage(`Explain what rule ${rules[0].id} means for my layout design and how to satisfy it.`)}
              className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors cursor-pointer"
            >
              Ask AI to explain {rules[0].id}
            </button>
          )}
        </div>
      </div>
    </McpUseProvider>
  );
}
