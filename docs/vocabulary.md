# Standard vocabularies: IPTC digital source type and C2PA

Reference for naming origin classes and writing manifests. The tracker should use these terms where one fits and add its own only where none does. Both lists were read from the primary sources on 2026-11-11; definitions are verbatim.

- IPTC NewsCodes, Digital Source Type: <https://cv.iptc.org/newscodes/digitalsourcetype/>
- C2PA Technical Specification 2.2, actions and ingredients: <https://spec.c2pa.org/specifications/specifications/2.2/specs/C2PA_Specification.html>

### Credit and licence for the quoted definitions

The code in this repository is under the Apache License 2.0. The definitions quoted on this page are not ours and keep their own licence:

- The codes, labels and definitions in "IPTC digital source type" are from the IPTC NewsCodes, copyright IPTC, International Press Telecommunications Council (<https://iptc.org>), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They are reproduced unchanged; the grouping and the notes around them are ours.
- The action names and meanings, the ingredient relationships and the two C2PA source types are from the C2PA Technical Specification 2.2, copyright the Coalition for Content Provenance and Authenticity (<https://c2pa.org>), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They are reproduced unchanged; the selection and ordering are ours.

The same codes appear in `packages/core/src/origin-vocabulary.js` as identifiers; the labels and descriptions there are the tracker's own wording.

## IPTC digital source type

How a piece of media was made. C2PA uses these as the `digitalSourceType` of an action, written as `http://cv.iptc.org/newscodes/digitalsourcetype/<code>`. The same codes appear unsigned in XMP as `Iptc4xmpExt:DigitalSourceType`.

| Code                                   | Label                                                    | Definition                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `digitalCapture`                       | Digital capture sampled from real life                   | The media was captured from a real-life source using a digital camera or digital recording device                                                                                                                                                                                                                                        |
| `computationalCapture`                 | Multi-frame computational capture sampled from real life | The media is the result of capturing multiple frames from a real-life source using a digital camera or digital recording device, then automatically merging them into a single frame using digital signal processing techniques and/or non-generative AI. Includes High Dynamic Range (HDR) processing common in smartphone camera apps. |
| `negativeFilm`                         | Digitised from a transparent negative                    | The media was digitised from a negative on film or other transparent medium                                                                                                                                                                                                                                                              |
| `positiveFilm`                         | Digitised from a transparent positive                    | The media was digitised from a positive on a transparency or other transparent medium                                                                                                                                                                                                                                                    |
| `print`                                | Digitised from a non-transparent medium                  | The media was digitised from a non-transparent medium such as a photographic print                                                                                                                                                                                                                                                       |
| `humanEdits`                           | Human-edited media                                       | Augmentation, correction or enhancement by one or more humans using non-generative tools                                                                                                                                                                                                                                                 |
| `compositeWithTrainedAlgorithmicMedia` | Edited using Generative AI                               | Augmentation, correction or enhancement using a Generative AI model, such as with inpainting or outpainting operations                                                                                                                                                                                                                   |
| `algorithmicallyEnhanced`              | Algorithmically-altered media                            | Modification or correction by algorithm without changing the main content of the media, initiated or configured by a human, such as sharpening or applying noise reduction                                                                                                                                                               |
| `digitalCreation`                      | Digital creation                                         | Media created by a human using non-generative tools                                                                                                                                                                                                                                                                                      |
| `dataDrivenMedia`                      | Data-driven media                                        | Digital media representation of data via human programming or creativity                                                                                                                                                                                                                                                                 |
| `trainedAlgorithmicMedia`              | Created using Generative AI                              | Digital media created algorithmically using an Artificial Intelligence model trained on captured content                                                                                                                                                                                                                                 |
| `algorithmicMedia`                     | Pure algorithmic media                                   | Media created purely by an algorithm not based on any sampled training data, e.g. an image created by software using a mathematical formula                                                                                                                                                                                              |
| `screenCapture`                        | Screen capture                                           | A capture of the contents of the screen of a computer or mobile device                                                                                                                                                                                                                                                                   |
| `virtualRecording`                     | Virtual event recording                                  | Live recording of virtual event based on Generative AI and/or captured elements                                                                                                                                                                                                                                                          |
| `composite`                            | Composite of elements                                    | Mix or composite of several elements, any of which may or may not be generative AI                                                                                                                                                                                                                                                       |
| `compositeCapture`                     | Composite of captured elements                           | Mix or composite of several elements that are all captures of real life                                                                                                                                                                                                                                                                  |
| `compositeSynthetic`                   | Composite including generative AI elements               | Mix or composite of several elements, at least one of which is Generative AI                                                                                                                                                                                                                                                             |

Retired, do not write: `minorHumanEdits` (2024-09-17, use `humanEdits`), `digitalArt` (2024-09-17, use `digitalCreation`), `softwareImage` (2022-06-14, use a more specific term). A reader should still recognise them in old files.

C2PA 2.2 adds two source types of its own under `http://c2pa.org/digitalsourcetype/`:

- `empty`: Media whose digital content is effectively empty, such as a blank canvas or zero-length video.
- `trainedAlgorithmicData`: Data that is the result of algorithmically using a model derived from sampled content and data. Differs from the IPTC `trainedAlgorithmicMedia` in that the result isn't a media type (e.g., image or video) but is a data format (e.g., CSV, pickle).

A `c2pa.created` action records the nature of the asset at its inception and carries the source type. A `c2pa.opened` action needs none.

## C2PA actions

What was done to the asset. Entries of the `c2pa.actions` assertion. A standard manifest must start with `c2pa.created` or `c2pa.opened`.

| Action                 | Meaning                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `c2pa.created`         | The asset was first created.                                                                                                                                                                                  |
| `c2pa.opened`          | An existing asset was opened and is being set as the parentOf ingredient.                                                                                                                                     |
| `c2pa.placed`          | Added/Placed one or more componentOf ingredient(s) into the asset.                                                                                                                                            |
| `c2pa.removed`         | A componentOf ingredient was removed.                                                                                                                                                                         |
| `c2pa.edited`          | Generalized actions that would be considered editorial transformations of the content.                                                                                                                        |
| `c2pa.edited.metadata` | Modifications to asset metadata or a metadata assertion but not the asset's digital content.                                                                                                                  |
| `c2pa.enhanced`        | Applied enhancements such as noise reduction, multi-band compression, or sharpening that represent non-editorial transformations of the content.                                                              |
| `c2pa.addedText`       | (visible) Textual content was inserted into the asset, such as on a text layer or as a caption.                                                                                                               |
| `c2pa.adjustedColor`   | Changes to tone, saturation, etc.                                                                                                                                                                             |
| `c2pa.changedSpeed`    | Reduced or increased playback speed of a video or audio track                                                                                                                                                 |
| `c2pa.converted`       | The format of the asset was changed.                                                                                                                                                                          |
| `c2pa.cropped`         | Areas of the asset's digital content were cropped out.                                                                                                                                                        |
| `c2pa.deleted`         | Areas of the asset's digital content were deleted.                                                                                                                                                            |
| `c2pa.drawing`         | Changes using drawing tools including brushes or eraser.                                                                                                                                                      |
| `c2pa.dubbed`          | Changes were made to audio, usually one or more tracks of a composite asset.                                                                                                                                  |
| `c2pa.filtered`        | Changes to appearance with applied filters, styles, etc.                                                                                                                                                      |
| `c2pa.orientation`     | Changes to the direction and position of content.                                                                                                                                                             |
| `c2pa.published`       | Asset is released to a wider audience.                                                                                                                                                                        |
| `c2pa.redacted`        | One or more assertions were redacted                                                                                                                                                                          |
| `c2pa.repackaged`      | A conversion of one packaging or container format to another. Content is repackaged without transcoding. This action is considered as a non-editorial transformation of the parentOf ingredient.              |
| `c2pa.resized`         | Changes to either content dimensions, its file size or both                                                                                                                                                   |
| `c2pa.transcoded`      | A conversion of one encoding to another, including resolution scaling, bitrate adjustment and encoding format change. This action is considered as a non-editorial transformation of the parentOf ingredient. |
| `c2pa.translated`      | Changes to the language of the content.                                                                                                                                                                       |
| `c2pa.trimmed`         | Removal of a temporal range of the content.                                                                                                                                                                   |
| `c2pa.unknown`         | Something happened, but the claim_generator cannot specify what.                                                                                                                                              |
| `c2pa.watermarked`     | An invisible watermark was inserted into the digital content for the purpose of creating a soft binding.                                                                                                      |

Deprecated: `c2pa.color_adjustments` (use `c2pa.adjustedColor`).

## C2PA ingredient relationships

| Relationship  | Meaning                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `parentOf`    | The current asset is a derived asset or asset rendition of this ingredient. This relationship value is also used with update manifests.       |
| `componentOf` | The current asset is composed of multiple parts, this ingredient being one of them.                                                           |
| `inputTo`     | This ingredient was used as input to a computational process, such as an AI/ML model, that led to the creation or modification of this asset. |

## How the tracker uses them (decisions D11, D88)

An asset's **source type** is the IPTC code itself (the catalog field is `origin_class`). Labels are the tracker's own, chosen to be plain. Its **origin** is its place on the **origin spectrum**, which measures one thing: generative AI in what you see or hear (D88). The origin sets the colour. The left column is the origin; the position ids in the files (`captured`, `digital`, `assisted`, `hybrid`, `synthetic`, `unknown`) never change, so records made before D88 still read.

| Origin (id)                           | Source type label                                        | IPTC code                              | In the picker's short list         |
| ------------------------------------- | -------------------------------------------------------- | -------------------------------------- | ---------------------------------- |
| Captured (`captured`)                 | Captured                                                 | `digitalCapture`                       | yes                                |
|                                       | Captured (multi-frame)                                   | `computationalCapture`                 | no, kept when a device declares it |
|                                       | Scanned                                                  | `print`                                | yes                                |
|                                       | Scanned from a negative                                  | `negativeFilm`                         | no                                 |
|                                       | Scanned from a transparency                              | `positiveFilm`                         | no                                 |
|                                       | Composite, camera only                                   | `compositeCapture`                     | yes                                |
|                                       | Human-edited                                             | `humanEdits`                           | no                                 |
| Digital, no generative AI (`digital`) | Rendered from code                                       | `algorithmicMedia`                     | yes                                |
|                                       | Human-made                                               | `digitalCreation`                      | yes                                |
|                                       | Screen capture                                           | `screenCapture`                        | yes                                |
|                                       | Data-driven                                              | `dataDrivenMedia`                      | no                                 |
| Enhanced (`assisted`)                 | Enhanced                                                 | `algorithmicallyEnhanced`              | yes                                |
| Hybrid (`hybrid`)                     | Edited with generative AI                                | `compositeWithTrainedAlgorithmicMedia` | yes                                |
|                                       | Composite with AI                                        | `compositeSynthetic`                   | yes                                |
|                                       | any "Digital, no generative AI" type, instructions by AI | unchanged                              | flag                               |
| Generative AI (`synthetic`)           | AI-generated                                             | `trainedAlgorithmicMedia`              | yes                                |
| Unknown (`unknown`)                   | Composite                                                | `composite`                            | no                                 |
|                                       | Virtual event recording                                  | `virtualRecording`                     | yes                                |
|                                       | Unknown                                                  | none                                   | yes                                |

Why these places (D88):

- **Enhanced** is IPTC's "algorithmically-altered media": sharpened, denoised, upscaled or restored without changing the main content. It is not generative and often not AI at all. A restoration or upscale whose model invents detail is a generative edit (`compositeWithTrainedAlgorithmicMedia`), so Hybrid.
- **Hybrid** is human and generative-AI work in one asset: a composite with an AI-generated piece, a generative edit, or graphics whose code an AI wrote.
- **`composite` and `virtualRecording` are Unknown** because IPTC's own definitions allow generative AI in them or not ("any of which may or may not be generative AI"; a virtual event "based on Generative AI and/or captured elements").
- **`humanEdits` is Captured.** IPTC added it in 2024 in place of "original media with minor human edits" (example: a retouched magazine photo): real media edited by people without generative tools.
- **A finished edit's origin comes from its cut**, not its term. The tracker writes IPTC's `composite` for a cut that mixes pieces without generative AI and is not all captures, as IPTC has no closer term; its origin is then the furthest position among its pieces (Captured, Digital or Enhanced). Any generated or hybrid piece makes it Hybrid, and a piece of unknown origin leaves it Unknown (`compositePosition`). Confirming that result keeps it (D92); only a person who chooses `composite` from the list gets IPTC's meaning: Unknown.
- **Unknown is a starting point.** A person sets the source type, and the change goes into the asset's history. A file's own signed credentials stay as they are; the classification is the creator's claim beside them.
- **Known gap:** a single file that mixes real footage with graphics made without AI has no exact IPTC term (`compositeCapture` needs every piece to be a capture).

Two things the IPTC list does not cover are attributes of an asset, not source types:

- **Signed by.** Nobody, the capture device, the tool that made the file, or the creator at ingest. A source type says how the media was made; a signature says who vouches for that.
- **Instructions written by AI** (`ai_assisted`). An AI model wrote the instructions (code, a design file) and an ordinary program drew the pixels, as with motion graphics coded with an AI assistant. `algorithmicMedia` assumes no trained model was involved and `digitalCreation` a human with non-generative tools, so neither fits exactly. The tracker keeps the source type that describes the pixels and adds the flag, which moves the asset to Hybrid (D88; before it, to a position called AI-assisted): a generative model decided much of what is seen. The flag is narrow: generative fill on part of a picture is a source type of its own, Edited with generative AI. C2PA has a term for the code itself, `trainedAlgorithmicData`; recording it as an ingredient is planned (docs/planned-features.md).

An asset's type (`archival` among them) still marks material from an archive. It says nothing about how the material was made, so it never moves the origin: a scanned print is Captured, an upscale of it Enhanced. The app's redesign stops asking for it and keeps the context instead: who supplied the material, as a credit, and when it was recorded, as its original date.

### What real tools write

Read from files in a test project on 2026-11-11, Pixel photos on 2026-12-03, and a plug-in upscale in Photoshop on 2026-12-05. Tools apply the terms loosely, so the tracker stores what the file says and decides the spectrum position itself.

| Tool                                             | What it declares                                                                                                                                                                                                                                    | How the tracker reads it                                                                                             |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Google Pixel 10 Pro, video                       | `c2pa.created` with `computationalCapture`                                                                                                                                                                                                          | Captured, signed by the device                                                                                       |
| Google Pixel 10 Pro, portrait photo              | `c2pa.created` with `computationalCapture`, then `c2pa.enhanced` with `algorithmicallyEnhanced` (the background blur)                                                                                                                               | Enhanced, signed by the device: a later step that goes further along the spectrum decides (D91, read 3 Dec 2026)     |
| Adobe Firefly, video                             | `c2pa.created` with C2PA `empty`, then `c2pa.edited` with `compositeWithTrainedAlgorithmicMedia`                                                                                                                                                    | AI-generated: nothing but the model filled the canvas                                                                |
| ElevenLabs, audio                                | `c2pa.created` with `trainedAlgorithmicMedia`                                                                                                                                                                                                       | AI-generated                                                                                                         |
| Adobe Premiere Pro, export                       | `c2pa.created` with `compositeWithTrainedAlgorithmicMedia`, then `c2pa.placed` per ingredient                                                                                                                                                       | Composite with AI: it has placed ingredients, so it is a composite, not one edited asset                             |
| Topaz Gigapixel inside Adobe Photoshop 28, photo | Photoshop: `c2pa.opened` the photo, `c2pa.edited` (an upscale, no source type), then two `c2pa.placed` layers; the placed layer's own manifest, signed by Topaz Labs: `c2pa.opened`, then `c2pa.edited` with `compositeWithTrainedAlgorithmicMedia` | Edited with generative AI, Hybrid: a placed piece's own credentials declare a generative edit (D98, read 5 Dec 2026) |

### Palette

One colour per spectrum position, as CSS custom properties in `src/client/app.css` (redesigned with the app, D89). The app is light; the dark palette waits for a theme switch. A downstream brand overrides the same six names, and the logo's five-step strip reads them too.

| Origin                    | Custom property         | Light (the app) | Dark (kept for a switch) |
| ------------------------- | ----------------------- | --------------- | ------------------------ |
| Captured                  | `--pt-origin-captured`  | `#23845e`       | `#4fb38a`                |
| Digital, no generative AI | `--pt-origin-digital`   | `#5b8db8`       | `#7faad0`                |
| Enhanced                  | `--pt-origin-assisted`  | `#d49a2a`       | `#e0b04e`                |
| Hybrid                    | `--pt-origin-hybrid`    | `#e0663e`       | `#ef8562`                |
| Generative AI             | `--pt-origin-synthetic` | `#7246c9`       | `#9b7be6`                |
| Unknown                   | `--pt-origin-unknown`   | `#7d838c`       | `#8b919a`, a hatch       |

The order runs from green (recorded from life) through blue and amber to coral and purple (generative AI), and the colours also differ in lightness, so they can be told apart without hue alone. Unknown is always drawn as a hatch, never a solid colour, so it never reads as a verdict. Purple was kept over red for generative AI for the same reason. Two positions playing at once are drawn as diagonal stripes in both colours. Colour means origin and nothing else in the app: kind is shown by shape and icon.
