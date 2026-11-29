# Changelog

All notable changes to Dev Toolora are listed here. The project follows
[Semantic Versioning](https://semver.org/).

## 0.9.1 - 2026-11-29

The extension is now on the VS Code Marketplace, and the web and Marketplace pages point to it.

### Web

- The Extension page and the home page link to the extension on the VS Code Marketplace, and the
  Extension page shows how to install it from Quick Open.
- Tool pages and the home page have clearer titles in search results and browser tabs.

### VS Code extension

- A clearer name and more keywords on the Marketplace, so the extension is easier to find.
- The Marketplace page lists popular tools, explains why everything runs locally and links to the
  website, the source code and the issue tracker.

## 0.9.0 - 2026-11-28

The first public release, as a public beta on the web and as an extension for VS Code, Cursor,
Antigravity and other VS Code-compatible editors. The desktop app follows in a later release.

### Tools

- More than 250 local developer tools in 18 categories, from JSON, YAML, XML and CSV formatting and
  conversion to encoders, hashes, keys and certificates, network calculators, CSS generators, image
  and PDF tools, and log and config helpers.
- Every tool runs on your device. Input, selections and files are never sent anywhere, and the web
  version works offline after the first visit. HEIC conversion and image OCR download their engine
  the first time you use them online.
- Every tool ships with samples, documentation and clear errors. Inputs that are ambiguous or out of
  range produce a warning or an error instead of a silently changed result.

### Web

- Searchable catalog with categories, favorites and shareable settings links that never include
  your input.
- Installable PWA with light and dark themes.

### VS Code extension

- Run tools on the selection from the context menu or the Command Palette, and replace the
  selection, insert at the cursor or open the result in a new editor.
- Sidebar catalog with favorites and recent tools; the panel follows your VS Code theme and reflows
  as you resize it.
