import { defineConfig } from "vite";

// Relative addresses, so the same build can be served by a web server and by
// Electron's own protocol. The page imports the real core package and the
// pinned trust lists from the repository above this folder.
export default defineConfig({
	base: "./",
	server: { fs: { allow: ["../.."] } },
	build: { target: "es2024", chunkSizeWarningLimit: 4000 },
});
