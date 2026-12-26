# Hinweise zu Bausteinen Dritter

Lagerplaner 3D enthält die folgenden Bausteine Dritter. Für sie gelten ausschließlich deren eigene Lizenzen; der Urheberhinweis von Lagerplaner 3D erstreckt sich nicht auf sie.

| Baustein | Version | Lizenz | Enthalten in |
|---|---|---|---|
| three.js | r170 | MIT | Quellcode (`app/vendor/three/`), Installationspaket |
| Inter (Schrift) | 4.0 | SIL Open Font License 1.1 | Quellcode (`app/handbuch/fonts/`), Installationspaket, Handbuch-PDF |
| Electron | 33.2.1 | MIT | Installationspaket (`/opt/lagerplaner3d/electron/`) |
| Chromium und dessen Bausteine (u. a. ffmpeg, Node.js, NSS, ICU) | mit Electron 33.2.1 | verschiedene, u. a. BSD, MIT, Apache-2.0, MPL-2.0, LGPL-2.1 | Installationspaket, Lizenztexte in `/opt/lagerplaner3d/electron/LICENSES.chromium.html` |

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

Electron enthält Chromium mit 373 Bausteinen. Die vollständigen Copyright-Vermerke und Lizenztexte liegen dem Installationspaket als `/opt/lagerplaner3d/electron/LICENSES.chromium.html` bei und werden mit jedem Release als `LICENSES.chromium.html` veröffentlicht.

Laut `LICENSES.chromium.html` stehen folgende Bausteine (auch) unter der GNU Lesser General Public License: Android NDK, Braille Translation Library, Checker Qual, core-common, Eigen, feature-delivery, ffmpeg, glibc, grpc, hunspell dictionaries, hyphenation-patterns, ISimpleDOM COM interfaces for accessibility, libbrlapi, libsecret, libusbx, Mozilla Personal Security Manager, Mozilla Windows Cert code, Netscape Portable Runtime (NSPR), Network Security Services (NSS), newlib-extras, plasma-wayland-protocols, play-services-auth, play-services-auth-base, play-services-base, play-services-basement, play-services-identity-credentials, play-services-location, play-services-tasks, pyasn1, Speech Dispatcher, url_parse, v4l-utils, WebKit, XZ Utils. ffmpeg ist als eigene, austauschbare Bibliothek `libffmpeg.so` eingebunden.

<details><summary>Alle Bausteine</summary>

2-dim General Purpose FFT (Fast Fourier/Cosine/Sine Transform) Package, @puppeteer/replay, Abseil, abseil, Accessibility Audit library, from Accessibility Developer Tools, Acorn, a tiny, fast JavaScript parser written in JavaScript., Alliance for Open Media Video Codec, Almost Native Graphics Layer Engine, Android, Android Explicit Synchronization, Android NDK, Android Open Source Project - App Compat Library, Android SDK, Android Support Library Annotations, Android System SDK, Animal Sniffer Annotations, Anonymous Tokens, Anti-Grain Geometry, apiclient, ARCore SDK, ARCore SDK client library for Chrome, ARM_NEON_2_x86_SSE, atomicfu, AutoService, AXE-CORE Accessibility Audit, Better together core components, Blackmagic DeckLink SDK - Mac, blink HTMLTokenizer, BoringSSL, Braille Translation Library, Brotli, BSDiff, bspatch, C++ port of zxcvbn, an advanced password strength estimation library., C++ Signal/Slot Library, cachetools, Cardboard SDK, CastCore Publics, CF, Checked in build outputs generated on Windows., Checker Qual, Checker Util, Chrome d8 for executing javascript, ChromeOS Components, ChromeVox, Chromium OS system API, ChromiumUpdater, CityHash, Closure Library, CodeMirror 5, CodeMirror 6, Compact Encoding Detection, Compact Language Detector v3, Core ML Tools, core-common, coverage.py, cpu_features, cpuinfo, CrabbyAvif - Library for decoding AVIF files., Crashpad, CRC32C, CSP Evaluator Core Library, a tool that allows developers to check if a Content Security Policy (CSP) serves as mitigation against XSS attacks, d3, Dagger, Darwin, dav1d is an AV1 decoder :), Dawn, Devtools-Frontend, dom-distiller-js, EasyList, Eigen, Emoji Segmenter, emoji-metadata, error-prone annotations, etc1, Expat XML Parser, FarmHash, fast_float, feature-delivery, ffmpeg, Fiat-Crypto: Synthesizing Correct-by-Construction Code for Cryptographic Primitives, FideltyFX Single Pass Downsampler, FindBugs-jsr305, firebase-annotations, firebase-common, firebase-components, firebase-encoders, firebase-encoders-json, firebase-iid, firebase-iid-interop, firebase-installations, firebase-installations-interop, firebase-measurement-connector, firebase-messaging, flac, FlatBuffers, Flot, fontconfig, FP16, FreeType, Fuchsia GN SDK, Fuse.js, FXDiv, gemmlowp, General Purpose FFT (Fast Fourier/Cosine/Sine Transform) Package, getopt, GifPlayer Animated GIF Library, glibc, Google Android Annotations Library, Google App Engine Pipeline, Google Chrome Content Analysis Connector Agent SDK, Google Closure Library, Google Cloud Storage Client Library, Google Double Conversion, Google Input Tools, Google Toolbox for Mac, Google Trust Services Recommended Roots, google-auth, google-glog's symbolization library, google-jstemplate, Granite, grpc, Gson, gsutil, gtk, Guava InternalFutureFailureAccess and InternalFutures, Guava: Google Core Libraries for Java, harfbuzz-ng, Headers for DirectX APIs., Headers for the Windows 10 WebAuthn API (webauthn.dll), Highway: C++ library for SIMD, Hilt Core, httplib2, hunspell, hunspell dictionaries, hyphenation-patterns, IAccessible2 COM interfaces for accessibility, iccjpeg, icu, ijson, Implementation of WebDriver BiDi standard, inspector protocol, International Phone Number Library, intl-messageformat, io.grpc:grpc-api, io.grpc:grpc-binder, io.grpc:grpc-context, io.grpc:grpc-core, io.grpc:grpc-protobuf-lite, io.grpc:grpc-stub, ipcz, ISimpleDOM COM interfaces for accessibility, J2ObjC Annotations, Jakarta Dependency Injection, javax.inject, Jinja2 Python Template Engine, JNI Zero, jpeg-js, jsoncpp, jszip, Khronos header files, khronos_platform, Kotlin Android Extensions Runtime, Kotlin Standard Library, kotlinx-coroutines-android, kotlinx-coroutines-core, kotlinx-coroutines-guava, kotlinx-serialization-core, Lens Protos, LevelDB: A Fast Persistent Key-Value Store, libaddressinput, libavif - Library for encoding and decoding .avif files, libavif - Library for extracting metadata from .avif files, libbrlapi, libcxx, libcxxabi, libei, libevent, libgav1, libipp, libjingle XMPP and xmllite libraries, libjpeg-turbo, libpng, libprotobuf-mutator, libsecret, libsrtp, LibTIFF, libunwind, libusbx, libutf, libvpx, libx11, libxcb-keysyms, libxml, libxslt, libyuv, libzip, Lighthouse, Lighthouse i18n.js, linux-syscall-support, Lit, Lottie Web, lottie_ios, LZMA SDK, Marked, Material color utilities, Material Components for Android, Material Components for iOS, Material Design Icons, Material Font Disk Loader iOS, Material Internationalization for iOS, Material Roboto Font Loader iOS, Material Sprited Animation View, Material Text Accessibility iOS, Material Web Components, MediaController Android sample., MediaPipe, Mediapipe Tasks Vision, MediaStoreUtils Android sample., mesa_headers, Metrics Protos, minigbm, mitt, modp base64 decoder, Motion Animator for Objective-C, Motion Interchange for Objective-C, Motion Transitioning for Objective-C, Mozilla Personal Security Manager, Mozilla Windows Cert code, Nearby Connections Library, Netscape Portable Runtime (NSPR), Network Security Services (NSS), newlib-extras, Node.js, NVidia Control X Extension Library, oauth2client, Oboe.js, okio, Omnibox Protos, One Euro Filter, Open Screen Protocol Library, OpenH264, OpenJPEG, opus, OTS (OpenType Sanitizer), pako, pako - zlib port to javascript, very fast!, Parcelize Runtime, parsel, Paul Hsieh's SuperFastHash, PDFium, Perfetto, perfmark:perfmark-api, PFFFT: a pretty fast FFT., plasma-wayland-protocols, play-services-auth, play-services-auth-api-phone, play-services-auth-base, play-services-base, play-services-basement, play-services-cast, play-services-cast-framework, play-services-clearcut, play-services-cloud-messaging, play-services-flags, play-services-gcm, play-services-identity-credentials, play-services-iid, play-services-instantapps, play-services-location, play-services-phenotype, play-services-stats, play-services-tasks, play-services-vision, play-services-vision-common, Polymer, Portaudio library for mac, pprof, Private Join and Compute subset, Protected Content Interface for libva, Protocol Buffers, Protocol Buffers (javascript), Protocol Buffers [Lite], PSM (Private Set Membership) client side, pthreadpool, Puffin deterministic deflate recompressor, Puppeteer Core, pyasn1, pyfakefs, pyparsing, python-gflags, QUICHE, Quick Color Management System, rapidhash, re2 - an efficient, principled regular expression library, Recurrent neural network for audio noise reduction, Redux, rjsmin, rxjs, Secure Message, Selenium Atoms, Sentencepiece, Simple Homomorphic Encryption Library with Lattices, simplejson, six, Sizzle, Skia, SMHasher, Snappy: A fast compressor/decompressor, Speech Dispatcher, Speech Rule Engine, SPIR-V Headers, SPIR-V Tools, SPIRV-Headers, SPIRV-Tools, sql sqrt floor, sqlite, Squirrel, SwiftShader, Tamachiyomi, TensorFlow Lite, TensorFlow Lite Support, TensorFlow Models, TensorFlow Text, test262-harness, Text Fragments Polyfill, The Chromium Project, The Diff Match and Patch libraries offer robust algorithms to perform the operations required for synchronizing plain text., The Incremental Distributed Point Functions library, The ruy matrix multiplication library, The USB ID Repository, third-party-web, Tiny CBOR, transport-api, typ, UKey2, Unicode Common Locale Data Repository, UnRAR source for decompressing .RAR and other files., URI Template Parser, URL Pattern Library, url_parse, v4l-utils, V8 fork of fdlibm, V8 JavaScript Engine, Volk Meta loader for Vulkan API, Vulkan API headers, Vulkan Deps, Vulkan Loader Components, VulkanMemoryAllocator, Wasm C/C++ API, Wasmparser, wayland, wayland-protocols, Web Vitals, webapp2, WebKit, WebM container parser and writer., WebP image encoder/decoder, WebRTC, Wicked Good XPath, Windows Template Library (WTL), woff2, Wuffs (Wrangling Untrusted File Formats Safely), x11proto, xdg-user-dirs, xdg-utils, XNNPACK, xnu, xxHash, XZ Utils, zlib, zod, Zstandard

</details>
