// Item 2: is the memory c2pa-web takes on a large file its own, or the
// browser's? A bare worker reads the file the way c2pa-web does above 50 MB
// (FileReaderSync on one slice after another, in one uninterrupted run), in
// pieces of the size given, and keeps nothing.
const worker = `onmessage = ({ data: { file, piece } }) => {
	let n = 0;
	for (let at = 0; at < file.size; at += piece)
		n += new FileReaderSync().readAsArrayBuffer(file.slice(at, at + piece)).byteLength;
	postMessage(n);
};`;

export async function bareReads(file: File, pieceMB: number) {
	const url = URL.createObjectURL(
		new Blob([worker], { type: "text/javascript" }),
	);
	const w = new Worker(url);
	const t0 = performance.now();
	const bytes = await new Promise<number>((ok, no) => {
		w.onmessage = (e) => ok(e.data);
		w.onerror = (e) => no(new Error(e.message));
		w.postMessage({ file, piece: pieceMB * 1024 * 1024 });
	});
	const ms = Math.round(performance.now() - t0);
	w.terminate();
	URL.revokeObjectURL(url);
	return { pieceMB, read: bytes, ms };
}
