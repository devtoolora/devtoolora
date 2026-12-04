# Dev Toolora for VS Code

[Web](https://devtoolora.com) · [GitHub](https://github.com/devtoolora/devtoolora) ·
[Open VSX](https://open-vsx.org/extension/devtoolora/devtoolora) ·
[Report a bug](https://github.com/devtoolora/devtoolora/issues)

<!-- Demo GIF goes here: select text, run a tool, put the result back. -->

More than 250 developer tools that run on your computer: format and validate JSON, YAML and XML,
encode and decode Base64, URLs and JWTs, generate UUIDs and hashes, convert timestamps, compare
text and much more. Select text, pick a tool and put the result back without leaving your file.

Nothing you paste, select or open is sent anywhere. The extension has no accounts, no analytics and
no telemetry, and it makes no network requests. After a few days of use it may ask for a rating;
it counts tool uses only on your computer, and you can turn the request off with the
`devToolora.showRatingPrompt` setting.

## Popular tools

- **JSON Format**: format, minify and validate JSON.
- **JSON to TypeScript Types**: turn a JSON sample into TypeScript types.
- **JWT Debugger**: decode, verify and sign JSON Web Tokens.
- **Base64 Encode / Decode**: convert text or files to and from Base64.
- **URL Encode / Decode**: encode or decode URL components and form values.
- **UUID Generator**: generate up to 100 random UUID v4 values.
- **Hash Generator**: hash text or files with SHA-256, SHA-512, SHA-1 or MD5.
- **Regex Tester**: inspect matches, capture groups and replacements.
- **Timestamp Converter**: convert Unix timestamps and ISO 8601 dates across time zones.
- **Text Diff**: compare two texts line by line.

## Why local?

Tokens, logs and customer data often end up in online tools that upload them to a server. Dev
Toolora runs every tool inside your editor, so your data never leaves your computer.

## Getting started

1. Open the Dev Toolora view in the Activity Bar and search for a tool.
2. Or select text, right-click and choose **Dev Toolora: Transform Selection...**.
3. Run the tool with the Run button or `Shift+Cmd+R` (`Shift+Ctrl+R` on Windows and Linux).
4. Replace the selection, insert at the cursor, copy, or open the result in a new editor.

## Commands

| Command | What it does |
| --- | --- |
| Dev Toolora: Transform Selection... | Pick a tool and load the selected text into it. |
| Dev Toolora: Suggest Tools for Selection | See which tools fit what you selected. |
| Dev Toolora: Run Tool... | Find a tool by name and open it. |
| Dev Toolora: Base64 Encode File | Encode a file from the Explorer. |
| Dev Toolora: Open Active Tool in Editor | Open the current tool in an editor tab. |
| Dev Toolora: Rate Dev Toolora | Open the extension's review page. |

## Good to know

- The panel uses the colors of your VS Code theme and reflows as you resize it.
- Your input is restored when the panel reloads, and favorites stay in the sidebar.
- File tools save new copies and never change the files you opened.
- Works in VS Code 1.96 or newer and in compatible editors.

## License

MIT. Third-party licenses ship in `dist/THIRD_PARTY_LICENSES.md` inside the extension.

## Feedback

If Dev Toolora saves you time,
[a rating on the Marketplace](https://marketplace.visualstudio.com/items?itemName=devtoolora.devtoolora&ssr=false#review-details)
helps others find it.
