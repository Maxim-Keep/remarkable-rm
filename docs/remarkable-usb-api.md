# reMarkable USB Web Interface API

The reMarkable tablet exposes an HTTP API over its USB network interface (`10.11.99.1`) when the USB web interface is enabled. This API provides document listing, downloading (as PDF or raw archive), uploading, thumbnails, and search.

This document is based on the community-documented API at [remarkable.guide](https://remarkable.guide/tech/usb-web-interface.html), the [rmweb](https://github.com/kg4zow/rmweb) project (reverse-engineered via Wireshark), and our own testing against firmware 3.26.

## Enabling the Web Interface

**On the tablet:** Settings > Storage > USB web interface > Toggle ON

**Via SSH** (if you have root access):

```bash
ssh root@10.11.99.1
sed -i 's/WebInterfaceEnabled=false/WebInterfaceEnabled=true/' \
  /home/root/.config/remarkable/xochitl.conf
systemctl restart xochitl
```

The API is then available at `http://10.11.99.1/`.

## Endpoints

### List Documents

```
GET /documents/
```

Returns a JSON array of all documents and folders in the root directory.

**Response:**

```json
[
  {
    "Bookmarked": false,
    "CurrentPage": 1,
    "ID": "bef8acd7-2e2a-458d-80bf-0cd0ffc7aedd",
    "ModifiedClient": "2023-08-05T12:51:55.584Z",
    "Parent": "",
    "Type": "DocumentType",
    "VisibleName": "My Notebook",
    "VissibleName": "My Notebook",
    "fileType": "notebook"
  },
  {
    "Bookmarked": false,
    "ID": "5f3c91fe-d8bc-4927-a426-646cf5fdea54",
    "ModifiedClient": "2024-03-26T18:55:53.775Z",
    "Parent": "",
    "Type": "CollectionType",
    "VisibleName": "My Folder",
    "VissibleName": "My Folder"
  }
]
```

**Field notes:**
- `Type`: `"DocumentType"` for documents, `"CollectionType"` for folders
- `VissibleName`: Misspelling present in the API (also available as `VisibleName`)
- `fileType`: `"notebook"` for handwritten notes, `"pdf"` for imported PDFs, `"epub"` for ebooks
- `Parent`: Empty string for root-level items, folder GUID for nested items
- `CurrentPage`: Last viewed page (0-indexed)

### List Folder Contents

```
GET /documents/{folder-id}
```

Returns documents and folders within a specific folder.

### Download as PDF

```
GET /download/{document-id}/placeholder
```

Downloads a **rendered PDF** of the document. This is the tablet's own rendering: pixel-perfect with correct fonts, colours, highlights, and layout.

**Response:** `application/pdf`

**Notes:**
- The PDF is generated on-demand by the tablet
- For notebooks, this includes all handwritten strokes, typed text, highlights, and annotations rendered exactly as they appear on the tablet
- Multi-page notebooks produce multi-page PDFs
- The endpoint path uses `placeholder` (not `pdf`); this appears to be a legacy naming

### Download Raw Archive

```
GET /download/{document-id}/rmdoc
```

Downloads the raw notebook archive as a ZIP file containing the `.rm` binary files, `.content` metadata, and `.metadata` file. Added in firmware v3.9.

**Response:** `application/zip`

**Archive contents:**
```
{document-id}.metadata        # Document metadata (JSON)
{document-id}.content         # Page list, settings, tool state (JSON)
{document-id}/{page-id}.rm    # Binary stroke data per page (v6 format)
```

The `.content` file includes:
- Page list with UUIDs, templates, and scroll positions
- `textScale`, `textAlignment`, `lineHeight`, `fontName` settings
- `extraMetadata` with last-used pen colours and sizes

### Get Thumbnail

```
GET /thumbnail/{document-id}
```

Downloads a thumbnail PNG of the document's last viewed page.

**Response:** `image/png` (384×512 pixels, RGB)

### Upload Document

```
POST /upload
```

Uploads a document to the most recently accessed folder.

**Request:** `multipart/form-data` with file attachment

### Search (Experimental)

```
POST /search/{keyword}
```

Searches documents by keyword. Noted as "under development"; may not be fully functional on all firmware versions.

### Application Log

```
GET /log.txt
```

Downloads the xochitl application log from `/home/root/log.txt`.

## Usage Examples

### List all notebooks

```bash
curl -s http://10.11.99.1/documents/ | \
  jq '.[] | select(.Type == "DocumentType") | {name: .VisibleName, id: .ID, type: .fileType}'
```

### Download a notebook as PDF

```bash
DOC_ID="c6c15720-0210-4459-96f0-1963ee001685"
curl -o notebook.pdf "http://10.11.99.1/download/${DOC_ID}/placeholder"
```

### Download raw .rm files

```bash
DOC_ID="c6c15720-0210-4459-96f0-1963ee001685"
curl -o notebook.rmdoc "http://10.11.99.1/download/${DOC_ID}/rmdoc"
unzip notebook.rmdoc -d notebook/
```

### Convert exported PDF to PNG (for OCR or display)

```bash
pdftoppm -png -r 300 notebook.pdf notebook-page
# Produces notebook-page-1.png, notebook-page-2.png, etc.
```

## Network Configuration

The tablet is accessible at `10.11.99.1` when connected via USB. SSH access uses:

```bash
ssh root@10.11.99.1
# Password is shown in Settings > General > Help > Copyrights and licenses
```

The web interface can also be exposed over WiFi using community tools like [webinterface-wifi](https://github.com/rM-self-serve/webinterface-wifi).

## References

- [remarkable.guide: USB Web Interface](https://remarkable.guide/tech/usb-web-interface.html)
- [rmweb](https://github.com/kg4zow/rmweb) - Go CLI tool (reverse-engineered via Wireshark)
- [rmWebUiTools](https://github.com/LinusCDE/rmWebUiTools) - Python tools for the USB web interface
- [awesome-reMarkable](https://github.com/reHackable/awesome-reMarkable) - Curated list of reMarkable projects

---

**[← Back to README](../README.md)**
