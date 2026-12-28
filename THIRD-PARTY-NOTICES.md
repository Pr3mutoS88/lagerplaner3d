# Hinweise zu Bausteinen Dritter

Lagerplaner 3D enthält die folgenden Bausteine Dritter. Für sie gelten ausschließlich deren eigene Lizenzen; der Urheberhinweis von Lagerplaner 3D erstreckt sich nicht auf sie.

| Baustein | Version | Lizenz | Enthalten in |
|---|---|---|---|
| three.js | r170 | MIT | Quellcode (`app/vendor/three/`), Installationspaket |
| Inter (Schrift) | 4.0 | SIL Open Font License 1.1 | Quellcode (`app/handbuch/fonts/`), Installationspaket, Handbuch-PDF |
| Electron | 45.8.2 | MIT | Installationspaket (`/opt/lagerplaner3d/electron/`) |
| Chromium und dessen Bausteine (u. a. ffmpeg, Node.js, NSS, ICU) | mit Electron 45.8.2 | verschiedene, u. a. BSD, MIT, Apache-2.0, MPL-2.0, LGPL-2.1 | Installationspaket, Lizenztexte in `/opt/lagerplaner3d/electron/LICENSES.chromium.html` |

---

## three.js

Quelle: https://threejs.org

```
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Inter

Copyright 2016–2023 The Inter Project Authors (https://github.com/rsms/inter). 
Für den Druck des Handbuchs in TrueType umgewandelt (keine Änderung der Glyphen); Reserved Font Name wird nicht verwendet.

```
SIL OPEN FONT LICENSE Version 1.1

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font
creation efforts of academic and linguistic communities, and to
provide a free and open framework in which fonts may be shared and
improved in partnership with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any
reserved names are not used by derivative works. The fonts and
derivatives, however, cannot be released under any other type of
license. The requirement for fonts to remain under this license
does not apply to any document created using the fonts or their
derivatives.

DEFINITIONS
Font Software refers to the set of files released by the
Copyright Holder(s) under this license and clearly marked as such.
This may include source files, build scripts and documentation.

Reserved Font Name refers to any names specified as such after
the copyright statement(s).

Original Version refers to the collection of Font Software
components as distributed by the Copyright Holder(s).

Modified Version refers to any derivative made by adding to,
deleting, or substituting in part or in whole any of the components
of the Original Version, by changing formats or by porting the Font
Software to a new environment.

Author refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person
obtaining a copy of the Font Software, to use, study, copy, merge,
embed, modify, redistribute, and sell modified and unmodified copies
of the Font Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
   in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
   redistributed and/or sold with any software, provided that each
   copy contains the above copyright notice and this license. These
   can be included either as stand-alone text files, human-readable
   headers or in the appropriate machine-readable metadata fields
   within text or binary files as long as those fields can be easily
   viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
   Name(s) unless explicit written permission is granted by the
   corresponding Copyright Holder. This restriction only applies to
   the primary font name as presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the
   Font Software shall not be used to promote, endorse or advertise
   any Modified Version, except to acknowledge the contribution(s)
   of the Copyright Holder(s) and the Author(s) or with their
   explicit written permission.

5) The Font Software, modified or unmodified, in part or in whole,
   must be distributed entirely under this license, and must not be
   distributed under any other license. The requirement for fonts to
   remain under this license does not apply to any document created
   using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions
are not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED AS IS, WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL
THE COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR
CONSEQUENTIAL DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF THE USE OR INABILITY TO USE THE FONT
SOFTWARE OR FROM OTHER DEALINGS IN THE FONT SOFTWARE.
```

## Electron

Quelle: https://www.electronjs.org

```
Copyright (c) Electron contributors
Copyright (c) 2013-2020 GitHub Inc.

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Chromium (in Electron)

Electron enthält Chromium mit 490 Bausteinen. Die vollständigen Copyright-Vermerke und Lizenztexte liegen dem Installationspaket als `/opt/lagerplaner3d/electron/LICENSES.chromium.html` bei und werden mit jedem Release als `LICENSES.chromium.html` veröffentlicht.

Laut `LICENSES.chromium.html` stehen folgende Bausteine (auch) unter der GNU Lesser General Public License: Android NDK, Braille Translation Library, DirectX-Shader-Compiler, Eigen, ffmpeg, glibc, grpc, hunspell dictionaries, hyphenation-patterns, ISimpleDOM COM interfaces for accessibility, libbrlapi, libsecret, libusbx, Mozilla Personal Security Manager, Mozilla Windows Cert code, Netscape Portable Runtime (NSPR), plasma-wayland-protocols, ScreenAI Library, Speech Dispatcher, symphonia, symphonia-bundle-flac, symphonia-bundle-mp3, symphonia-codec-pcm, symphonia-codec-vorbis, symphonia-common, symphonia-core, symphonia-format-isomp4, symphonia-format-mkv, symphonia-format-ogg, symphonia-format-riff, symphonia-metadata, url_parse, v4l-utils, WebKit. ffmpeg ist als eigene, austauschbare Bibliothek `libffmpeg.so` eingebunden.

<details><summary>Alle Bausteine</summary>

2-dim General Purpose FFT (Fast Fourier/Cosine/Sine Transform) Package, @bufbuild/protobuf, @puppeteer/replay, Abseil, abseil, Acorn, a tiny, fast JavaScript parser written in JavaScript., adler2, aho-corasick, Alliance for Open Media Video Codec, Almost Native Graphics Layer Engine, Android Explicit Synchronization, Android NDK, Android Open Source Project - App Compat Library, Android SDK, android_system_properties, Anonymous Tokens, Anti-Grain Geometry, antlr4rust, anyhow, ARCore SDK, ARCore SDK client library for Chrome, ARM_NEON_2_x86_SSE, array-init, autocfg, AXE-CORE Accessibility Audit, base64, better_any, bit-set, bit-vec, bitflags, Blackmagic DeckLink SDK - Mac, blink HTMLTokenizer, BoringSSL, Braille Translation Library, Brotli, bytemuck, bytemuck_derive, byteorder, byteorder-lite, bytes, C++ Big Interger Library, C++ port of zxcvbn, an advanced password strength estimation library., calendrical_calculations, Cardboard SDK, CastCore Publics, CF, cfg-if, Checked in build outputs generated on Windows., ChromeOS Components, ChromeVox, Chromium OS system API, ChromiumUpdater, chrono, CityHash, Closure Library, CodeMirror 5, CodeMirror 6, codespan-reporting, Compact Encoding Detection, Compact Language Detector v3, compiler-rt, Core ML Tools, core-foundation-sys, core_maths, cpu_features, cpuinfo, CrabbyAvif - Library for decoding AVIF files., Crashpad, CRC32C, crc32fast, CSP Evaluator Core Library, a tool that allows developers to check if a Content Security Policy (CSP) serves as mitigation against XSS attacks, cxx, cxxbridge-flags, cxxbridge-macro, d3, Darwin, Darwin configd, dav1d is an AV1 decoder :), Dawn, Dependencies sourced from the upstream `chromium` repository, derivre, Devtools-Frontend, DFA UTF-8 Decoder, diplomat, diplomat-runtime, diplomat_core, DirectX-Shader-Compiler, displaydoc, dom-distiller-js, dragonbox, EasyList, EGL-Registry, Eigen, either, Emoji Segmenter, emoji-metadata, equivalent, etc1, Expat XML Parser, extended, FarmHash, fast_float, fdeflate, federated-compute, fend-core, ffmpeg, fft, Fiat-Crypto: Synthesizing Correct-by-Construction Code for Cryptographic Primitives, FideltyFX Single Pass Downsampler, fixed_decimal, flac, FlatBuffers, flate2, foldhash, font-types, fontconfig, FP16, FreeType, Fuchsia GN SDK, Fuse.js, FXDiv, gemmlowp, General Purpose FFT (Fast Fourier/Cosine/Sine Transform) Package, getopt, getrandom, GifPlayer Animated GIF Library, gl-matrix, glibc, Google Chrome Content Analysis Connector Agent SDK, Google Closure Library, Google Double Conversion, Google Input Tools, google-glog's symbolization library, googleapis, Granite, Gregory Pietsch getopt, grpc, gtk, harfbuzz, harfrust, hashbrown, Headers for DirectX APIs., Headers for WindowsAppsSDK, heck, Highway: C++ library for SIMD, hmac-sha256, hunspell, hunspell dictionaries, hyphenation-patterns, IAccessible2 COM interfaces for accessibility, iamf_tools, iana-time-zone, icu, icu_calendar, icu_calendar_data, icu_capi, icu_casemap, icu_casemap_data, icu_collections, icu_decimal, icu_decimal_data, icu_experimental, icu_experimental_data, icu_list, icu_list_data, icu_locale, icu_locale_core, icu_locale_data, icu_normalizer, icu_normalizer_data, icu_pattern, icu_plurals, icu_plurals_data, icu_properties, icu_properties_data, icu_provider, icu_provider_adapters, image, Implementation of WebDriver BiDi standard, In line A-law and u-law conversion routines, incremental-font-transfer, indexmap, Ink, inspector protocol, International Phone Number Library, intl-messageformat, ipcz, ISimpleDOM COM interfaces for accessibility, itertools, itoa, ixdtf, JNI Zero, jpeg-encoder, jpeg-js, JSON for Modern C++, json5, jsoncpp, JSZip, jxl, jxl_macros, jxl_simd, jxl_transforms, Khronos header files, Kotlin Standard Library, lazy_static, legacy-javascript, Lens Protos, LevelDB: A Fast Persistent Key-Value Store, libaddressinput, libbrlapi, libc, libcxx, libcxxabi, libei, libgav1, libipp, libjingle XMPP and xmllite libraries, libjpeg-turbo, libm, libprotobuf-mutator, libsecret, libsrtp, Libtess2, LibTIFF, libunwind, libusbx, libutf, libvpx, libx11, libxcb-keysyms, libxml, libxslt, libyuv, libzip, Lighthouse, Lighthouse i18n.js, linux-syscall-support, Lit, litemap, LiteRT, Little CMS, llguidance, llvm-libc, lock_api, log, Lottie Web, lottie_ios, LZMA SDK, Mann-Whitney U Test, Mantle, Marked, Material color utilities, Material Web Components, MediaController Android sample., MediaPipe, Mediapipe Tasks Vision, MediaStoreUtils Android sample., memchr, memo-map, messageformat, Metrics Protos, Microsoft Authentication Library for JavaScript (MSAL.js) for Browser-Based Single-Page Applications, Microsoft Edge WebView2 SDK, minigbm, minijinja, miniz_oxide, mitt, ml_dtypes, modp base64 decoder, moxcms, Mozilla Personal Security Manager, Mozilla Windows Cert code, murmur3, Nearby Connections Library, Netscape Portable Runtime (NSPR), Node.js, num-bigint, num-complex, num-derive, num-integer, num-rational, num-traits, NVidia Control X Extension Library, oak, Oboe.js, Omnibox Protos, once_cell, One Euro Filter, Open Screen Protocol Library, OpenGL-Registry, OpenH264, OpenJPEG, opus, ordered-float, OTS (OpenType Sanitizer), pako, parking_lot, parking_lot_core, parsel, Paul Hsieh's SuperFastHash, PDFium, Perfetto, PFFFT: a pretty fast FFT., plasma-wayland-protocols, png, Polymer, potential_utf, pprof, primal-check, Private Join and Compute subset, proc-macro2, Protected Content Interface for libva, Protocol Buffers, Protocol Buffers (javascript), protodatastore-cpp, PSM (Private Set Membership) client side, pthreadpool, Public Khronos WebGL Conformance Tests repository, Puffin deterministic deflate recompressor, Puppeteer Core, pxfm, pybind11, qr_code, QUICHE, quote, rapidhash, re2 - an efficient, principled regular expression library, ReactiveObjC, read-fonts, readability, Recurrent neural network for audio noise reduction, ref-cast, ref-cast-impl, regex-automata, regex-lite, regex-syntax, resb, rjsmin, rustfft, rustversion, rxjs, ryu, scopeguard, ScreenAI Library, Search Engines resources, Secure Message, Selenium Atoms, Sentencepiece, serde, serde_core, serde_derive, serde_json, serde_json_lenient, Sframe, sfv, shared-brotli-patch-decoder, simd-adler32, simdutf unicode transcoder, Simple Homomorphic Encryption Library with Lattices, simple-dns, simplejson, Sizzle, skera, Skia, skrifa, smallvec, SMHasher, Snappy: A fast compressor/decompressor, source-map-scopes-codec, Sparkle, Speech Dispatcher, Speech Rule Engine, SPIR-V Headers, SPIR-V Tools, SPIRV-Headers, SPIRV-Tools, spl sqrt floor, sqlite, Squirrel, stable_deref_trait, static_assertions, strck, strength_reduce, strum, strum_macros, subtle, SwiftShader, symphonia, symphonia-bundle-flac, symphonia-bundle-mp3, symphonia-codec-pcm, symphonia-codec-vorbis, symphonia-common, symphonia-core, symphonia-format-isomp4, symphonia-format-mkv, symphonia-format-ogg, symphonia-format-riff, symphonia-metadata, syn, synstructure, Tamachiyomi, temporal_capi, temporal_rs, TensorFlow Lite, TensorFlow Lite Support, TensorFlow Models, TensorFlow Text, tensorflow-federated, termcolor, Text Fragments Polyfill, The Chromium Project, The Diff Match and Patch libraries offer robust algorithms to perform the operations required for synchronizing plain text., The ITU G.722 codec, encode and decode part., The ruy matrix multiplication library, The USB ID Repository, third-party-web, thiserror, thiserror-impl, timezone_provider, Tiny CBOR, tinystr, toktrie, transpose, typed-arena, typed-path, UKey2, Unicode Common Locale Data Repository, unicode-ident, unicode-width, UnRAR source for decompressing .RAR and other files., URI Template Parser, URL Pattern Library, url_parse, utf16_iter, utf8_iter, uuid, v4l-utils, V8 fork of fdlibm, V8 JavaScript Engine, Volk Meta loader for Vulkan API, Vulkan API headers, Vulkan Deps, Vulkan Loader Components, VulkanMemoryAllocator, Wasmparser, wayland, wayland-protocols, Web Vitals, WebKit, WebM container parser and writer., WebP image encoder/decoder, WebRTC, Wicked Good XPath, winapi-util, Windows Template Library (WTL), windows-link, windows-sys, windows-targets, windows_aarch64_msvc, windows_i686_msvc, windows_x86_64_msvc, woff2, write-fonts, write16, writeable, Wuffs (Wrangling Untrusted File Formats Safely), x11proto, xdg-user-dirs, xml, XNNPACK, xnu, xxHash, yoke, yoke-derive, zerofrom, zerofrom-derive, zeroize, zeroize_derive, zerotrie, zerovec, zerovec-derive, zip, zlib, zmij, zod, zoneinfo64, Zstandard, zune-core, zune-jpeg

</details>
