import { describe, it, expect } from "vitest";
import { detectAndParse } from "../../../src/extraction/detect.js";
import { parsers } from "../../../src/extraction/parsers/index.js";

describe("parser registry", () => {
	it("every parser exports id, detect, parse", () => {
		for (const p of parsers) {
			expect(typeof p.id).toBe("string");
			expect(typeof p.detect).toBe("function");
			expect(typeof p.parse).toBe("function");
		}
	});

	it("parser ids are unique", () => {
		const ids = parsers.map((p) => p.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("detect() returns false on empty input for every parser", () => {
		for (const p of parsers) {
			expect(p.detect({}, {})).toBe(false);
			expect(p.detect(null, null)).toBeFalsy();
		}
	});
});

describe("detectAndParse, on tags that are not text", () => {
	it("still finds the platform in a list of creators", () => {
		const read = detectAndParse({ Creator: ["A. Person", "Freepik"] }, {});
		expect(read.platform).toBe("freepik");
	});

	it("reads a number as the text it was", () => {
		const read = detectAndParse({ Software: 2024, Description: 123 }, {});
		expect(read.platform).toBe("unknown");
		expect(read.data).toMatchObject({ modelName: "2024", prompt: "123" });
	});

	it("leaves a ComfyUI prompt that is a link to another node empty", () => {
		const graph = {
			1: { class_type: "CLIPTextEncode", inputs: { text: ["4", 0] } },
			2: { class_type: "CLIPTextEncode", inputs: { text: "a wooden door" } },
		};
		const read = detectAndParse({}, { prompt: JSON.stringify(graph) });
		expect(read.data.prompt).toBe("a wooden door");
	});
});
