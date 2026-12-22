/**
 * Parse ComfyUI PNG metadata.
 * ComfyUI stores workflow and prompt as JSON in PNG tEXt chunks.
 */

export const id = "comfyui";

// Fields we expect to populate from a well-formed ComfyUI workflow.
// Used by the dispatcher to compute extraction coverage — a low score flags
// the asset for review (parser may be stale vs current ComfyUI output).
export const coreFields = ["prompt", "seed", "modelName", "sampler"];

// An input holds a value, or a link to another node: ["4", 0].
const text = (v) => (typeof v === "string" ? v : "");
const value = (v) =>
	typeof v === "string" || typeof v === "number" ? String(v) : "";
const size = (v) => (typeof v === "number" ? v : 0);

export function detect(exifTags, chunks) {
	return !!(chunks?.prompt || chunks?.workflow);
}

export function parse(exifTags, chunks) {
	const result = {
		platform: "comfyui",
		prompt: "",
		negativePrompt: "",
		modelName: "",
		modelVersion: "",
		seed: "",
		steps: 0,
		cfgScale: "",
		sampler: "",
		scheduler: "",
		width: 0,
		height: 0,
		otherParams: {},
	};

	// ComfyUI stores the full prompt graph as JSON in the 'prompt' chunk
	const promptChunk = chunks?.prompt || chunks?.Prompt || "";
	if (promptChunk) {
		try {
			const graph = JSON.parse(promptChunk);
			result.otherParams.comfyWorkflow = graph;

			// Walk nodes to find useful values
			for (const node of Object.values(graph)) {
				const inputs = node?.inputs || {};
				const classType = text(node?.class_type);

				if (classType === "CLIPTextEncode" || classType.includes("Prompt")) {
					if (!result.prompt) result.prompt = text(inputs.text);
				}
				if (classType === "KSampler" || classType === "KSamplerAdvanced") {
					if (inputs.seed) result.seed = value(inputs.seed);
					if (inputs.steps) result.steps = size(inputs.steps);
					if (inputs.cfg) result.cfgScale = value(inputs.cfg);
					if (inputs.sampler_name) result.sampler = text(inputs.sampler_name);
					if (inputs.scheduler) result.scheduler = text(inputs.scheduler);
				}
				if (
					classType === "CheckpointLoaderSimple" ||
					classType.includes("Checkpoint")
				) {
					if (!result.modelName) result.modelName = text(inputs.ckpt_name);
				}
				if (classType === "EmptyLatentImage") {
					if (inputs.width) result.width = size(inputs.width);
					if (inputs.height) result.height = size(inputs.height);
				}
			}
		} catch {
			// Not valid JSON
		}
	}

	// Also check the 'workflow' chunk
	const workflowChunk = chunks?.workflow || "";
	if (workflowChunk && !result.otherParams.comfyWorkflow) {
		try {
			result.otherParams.comfyWorkflow = JSON.parse(workflowChunk);
		} catch {
			/* ignore */
		}
	}

	// Fall back to EXIF dimensions
	if (!result.width)
		result.width = exifTags?.ImageWidth || exifTags?.ExifImageWidth || 0;
	if (!result.height)
		result.height = exifTags?.ImageHeight || exifTags?.ExifImageHeight || 0;

	return result;
}
