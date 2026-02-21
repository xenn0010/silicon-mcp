import { McpUseProvider, useWidget, useCallTool, type WidgetMetadata } from "mcp-use/react";
import { z } from "zod";
import "../styles.css";

const propSchema = z.object({
  image_base64: z.string(),
  cell_name: z.string(),
  layers_visible: z.number(),
  bbox: z.array(z.number()).nullable(),
});

type Props = z.infer<typeof propSchema>;

export const widgetMetadata: WidgetMetadata = {
  description: "Layout viewer showing chip design screenshots",
  props: propSchema,
  exposeAsTool: false,
  metadata: { prefersBorder: false, invoking: "Rendering...", invoked: "Layout ready" },
};

export default function LayoutViewer() {
  const { props, isPending, sendFollowUpMessage } = useWidget<Props>();
  const { callTool: runDrc, isPending: drcPending } = useCallTool("drc-check");

  if (isPending) {
    return (
      <McpUseProvider autoSize>
        <div className="p-6 bg-gray-900 rounded-2xl">
          <div className="aspect-[4/3] bg-gray-800 rounded-lg animate-pulse flex items-center justify-center">
            <span className="text-gray-600 text-sm">Loading layout...</span>
          </div>
        </div>
      </McpUseProvider>
    );
  }

  const { image_base64, cell_name, layers_visible, bbox } = props;
  const bboxStr = bbox ? `[${bbox.map(v => v.toFixed(2)).join(", ")}]` : "full view";

  return (
    <McpUseProvider autoSize>
      <div className="bg-gray-900 text-white rounded-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-2 flex items-center justify-between">
          <div>
            <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">Layout View</div>
            <h2 className="text-lg font-bold">{cell_name}</h2>
            <div className="text-xs text-gray-500">{layers_visible} layers | {bboxStr}</div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => runDrc(null)}
              disabled={drcPending}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-green-500/20 text-green-400 hover:bg-green-500/30 transition-colors cursor-pointer disabled:opacity-50"
            >
              {drcPending ? "Running..." : "Run DRC"}
            </button>
            <button
              onClick={() => sendFollowUpMessage(`Describe what you see in the layout of cell ${cell_name}. What layers are present and what circuit elements can you identify?`)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors cursor-pointer"
            >
              Analyze
            </button>
          </div>
        </div>

        <div className="p-4">
          {image_base64 ? (
            <img
              src={`data:image/png;base64,${image_base64}`}
              alt={`Layout of ${cell_name}`}
              className="w-full rounded-lg border border-gray-700"
            />
          ) : (
            <div className="aspect-[4/3] bg-gray-800 rounded-lg flex items-center justify-center border border-gray-700">
              <div className="text-center">
                <div className="text-4xl mb-2">&#9881;</div>
                <div className="text-gray-400 text-sm">No screenshot available</div>
                <div className="text-gray-500 text-xs mt-1">Backend may be offline</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </McpUseProvider>
  );
}
