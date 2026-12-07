# PBIWise PDF Editor

Use [PBIWise PDF Editor](https://pdf.pbiwise.com/) online or run it locally. Both versions process documents in your browser. The local server listens on the loopback address and serves the interface and PDF libraries.

## Start on Windows

Double-click **Start PDF Editor.cmd**. The launcher uses Node.js 20.16 or later and installs the locked dependencies when needed. Once installed, the editor works offline. Keep the launcher window open while using it.

You can also run `npm ci` and `npm start` in this folder, then visit [http://127.0.0.1:4173](http://127.0.0.1:4173).

## Edit a PDF

1. Choose **Open PDF**, drop a file into the workspace, or use the built-in sample.
2. Use **Text**, **Draw**, **Highlight**, or **Cover** on a page. Use **Select** to move or remove markup or revise text you added.
3. Use the buttons under **Pages** to move, rotate, or delete the selected page. Use **Undo** and **Redo** as needed.
4. Choose **Download PDF** to save an edited copy.

The app adds markup over existing page content. To make a visual text correction, use **Cover** and then place new text over the covered area. Covered content can still be recovered from the file. Downloading writes markup into the PDF as page content. Keep the tab open if you want to continue moving or revising that markup. The text tool uses Helvetica and supports its Latin character set. Open an unlocked copy if your PDF is password-protected. Existing interactive fields and digital signatures are outside the editor's workflow.
