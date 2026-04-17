# reMarkable .rm File Format (v6)

This document describes the binary format used by reMarkable tablets running firmware 3.0+ for storing handwritten notes, typed text, and annotations. The format was introduced in late 2022, replacing the simpler v5 format.

This documentation combines publicly available reverse-engineering work with original discoveries made during the development of this library.

## Prior Work

- [rmscene](https://github.com/ricklupton/rmscene) by Rick Lupton: Python parser for v6 files, the primary reference implementation
- [remarkable_file_format](https://github.com/YakBarber/remarkable_file_format) by YakBarber: Kaitai Struct specification (rmv6.ksy)
- [reMarkable-kaitai](https://github.com/matomatical/reMarkable-kaitai) by matomatical: alternative Kaitai spec
- [remarkable.guide](https://remarkable.guide/tech/usb-web-interface.html): USB web interface API
- [plasma.ninja](https://plasma.ninja/blog/devices/remarkable/binary/format/2017/12/26/reMarkable-lines-file-format.html): original v5 format documentation

## File Structure

```
[43-byte ASCII header]
[block 0]
[block 1]
...
[block N]
```

### Header

43 bytes of ASCII text:
```
reMarkable .lines file, version=6          
```

The version digit is at offset 32. The header is padded with spaces to 43 bytes (not 44 as some documentation states).

### Block Structure

Each block has an 8-byte header followed by content:

```
uint32  size            Content length in bytes (excludes this 8-byte header)
uint8   unknown         Always 0
uint8   min_version     Minimum format version needed to read this block
uint8   current_version Block format version
uint8   block_type      Identifies the block type (see below)
[content]               'size' bytes of tagged data
```

## Tag-Length-Value Protocol

All block content uses a tagged field protocol. Each field starts with a varuint tag encoding both the field index and data type:

```
tag = (index << 4) | type
```

Tag types:
| Value | Name | Data |
|-------|------|------|
| 0x1 | Byte1 | 1 byte (bool or uint8) |
| 0x4 | Byte4 | 4 bytes (uint32 or float32, little-endian) |
| 0x8 | Byte8 | 8 bytes (float64, little-endian) |
| 0xC | Length4 | uint32 length + that many bytes (subblock) |
| 0xF | ID | CrdtId (uint8 part1 + varuint part2) |

Tags with index > 15 require multi-byte varuint encoding (e.g. index 8 with Byte4 type = `0x84 0x01`).

### Varuint Encoding (LEB128)

Variable-length unsigned integer, 7 bits per byte with continuation bit:
```
byte & 0x80 == 0  → last byte
byte & 0x80 != 0  → more bytes follow
value = sum of (byte & 0x7F) * 2^(7*position)
```

Values above 2^32 are possible (e.g. special anchor IDs use 48-bit values). Implementations using bitwise shift operators must handle this correctly; JavaScript's `<<` truncates to 32 bits.

### CrdtId

Two-part identifier used for CRDT ordering:
```
uint8    part1    Author/device identifier
varuint  part2    Sequence number
```

### LWW (Last-Write-Wins) Values

Wrapped in a Length4 subblock containing:
```
ID(1)    timestamp    CrdtId timestamp
[type](2) value      The actual value (bool, byte, float, id, or string)
```

## Block Types

| Type | Name | Description |
|------|------|-------------|
| 0x00 | MigrationInfo | Device/migration tracking |
| 0x01 | SceneTree | Tree structure: node-to-parent mapping |
| 0x02 | TreeNode | Group/layer properties (label, visibility, anchors) |
| 0x03 | SceneGlyphItem | Highlighted text (GlyphRange) |
| 0x04 | SceneGroupItem | Group reference within scene tree |
| 0x05 | SceneLineItem | Stroke/line data |
| 0x06 | SceneTextItem | Text item placeholder |
| 0x07 | RootText | Document-level typed text block |
| 0x08 | SceneTombstoneItem | Deleted item marker |
| 0x09 | AuthorIds | Author UUID mapping |
| 0x0A | PageInfo | Page statistics (loads, merges, text counts) |
| 0x0D | SceneInfo | Scene state (active layer, visibility) |

### SceneItemBlock Common Header (types 0x03-0x08)

All scene item blocks share a common header:
```
ID(1)    parent_id       Parent node CrdtId
ID(2)    item_id         This item's CrdtId
ID(3)    left_id         CRDT left neighbour
ID(4)    right_id        CRDT right neighbour
Byte4(5) deleted_length  Tombstone length (0 if alive)
```

Followed by an optional value subblock at index 6 containing a uint8 item_type and type-specific content.

### SceneLineItem (0x05) Value

```
uint8       item_type        Always 0x03
Byte4(1)    pen_type_id      Pen tool enum (see Pen Types)
Byte4(2)    colour_id        Base colour enum (see Colour Palette)
Byte8(3)    thickness_scale  Stroke thickness multiplier
Byte4(4)    starting_length  Starting length
Length4(5)  points_data      Point array (see Point Format)
ID(6)       timestamp        Creation timestamp
ID(7)       move_id          Optional move reference
Byte4(8)    rgba_colour      ⚡ BGRA colour override (see below)
```

### SceneGlyphItem (0x03) Value

```
uint8       item_type      Always 0x01
Byte4(2)    start          Optional start position
Byte4(3)    length         Text length
Byte4(4)    colour_id      Base colour enum
Length4(5)  text           Highlight text content
Length4(6)  rectangles     Rectangle array (varuint count + N * 4 * float64)
ID(7)       anchor_ref1    Optional anchor reference
ID(8)       anchor_ref2    Optional anchor reference
Byte1(9)    unknown_flag   Optional flag
Byte4(10)   rgba_colour    ⚡ BGRA colour override (see below)
```

## BGRA Colour Override (New Discovery)

**This field was discovered during the development of this library and is not documented in any prior work.**

The base colour field (index 2 in lines, index 4 in glyphs) uses an enum that maps all highlight tools to colour ID 9 ("highlight" = yellow). The actual per-stroke colour is stored in an optional tagged field appended after the standard block content:

- **SceneLineItem**: tag index **8**, type Byte4
- **SceneGlyphItem**: tag index **10**, type Byte4

The 4 bytes are packed as a **little-endian uint32 in BGRA byte order**:

```
byte 0: Blue
byte 1: Green
byte 2: Red
byte 3: Alpha
```

**Alpha semantics:**
- Alpha = 255: colour is fully defined; the pen's default opacity still applies
- Alpha < 255: overrides the pen's rendering opacity (e.g. shader alpha=64 renders at 25%)

**Examples:**
| Bytes | Decoded | Colour |
|-------|---------|--------|
| `75 ed ff ff` | B=117 G=237 R=255 A=255 | Yellow rgb(255,237,117) |
| `fe ea be ff` | B=254 G=234 R=190 A=255 | Blue rgb(190,234,254) |
| `85 ff ac ff` | B=133 G=255 R=172 A=255 | Green rgb(172,255,133) |
| `1c 1e 21 40` | B=28 G=30 R=33 A=64 | Dark grey at 25% opacity |

Older parsers skip these bytes as "extra data" during block position checking. The field is backward-compatible: when absent, the base colour enum is used.

## Point Format

### Version 2 (14 bytes, firmware 3.0+)

```
float32  x            X coordinate (origin: page centre)
float32  y            Y coordinate (origin: page top)
uint16   speed        Stylus motion velocity
uint16   width        Rendered point width
uint8    direction    Stylus tilt (0-255 maps to 0-2pi radians)
uint8    pressure     Stylus pressure (0-255)
```

### Version 1 (24 bytes, legacy)

```
float32  x            X coordinate
float32  y            Y coordinate
float32  speed        Raw speed * 4
float32  direction    Raw direction * 255 / (2*pi)
float32  width        Raw width * 4 (round to integer)
float32  pressure     Raw pressure * 255
```

The point version is determined by the block's `current_version` field (1 or 2).

## Pen Types

| ID | Name | Variant |
|----|------|---------|
| 0 | Paintbrush | v1 |
| 1 | Pencil | v1 |
| 2 | Ballpoint | v1 |
| 3 | Marker | v1 |
| 4 | Fineliner | v1 |
| 5 | Highlighter | v1 |
| 6 | Eraser | - |
| 7 | Mechanical Pencil | v1 |
| 8 | Eraser Area | - |
| 12 | Paintbrush | v2 |
| 13 | Mechanical Pencil | v2 |
| 14 | Pencil | v2 |
| 15 | Ballpoint | v2 |
| 16 | Marker | v2 |
| 17 | Fineliner | v2 |
| 18 | Highlighter | v2 |
| 21 | Calligraphy | - |
| 23 | Shader | - |

## Base Colour Palette

| ID | Name | RGB |
|----|------|-----|
| 0 | Black | (0, 0, 0) |
| 1 | Grey | (144, 144, 144) |
| 2 | White | (255, 255, 255) |
| 3 | Yellow | (251, 247, 25) |
| 4 | Green | (0, 255, 0) |
| 5 | Pink | (255, 192, 203) |
| 6 | Blue | (78, 105, 201) |
| 7 | Red | (179, 62, 57) |
| 8 | Grey Overlap | (125, 125, 125) |
| 9 | Highlight | (255, 235, 59) |
| 10 | Green 2 | (161, 216, 125) |
| 11 | Cyan | (139, 208, 229) |
| 12 | Magenta | (183, 130, 205) |
| 13 | Yellow 2 | (247, 232, 81) |

## RootText Block (0x07)

The typed text block contains CRDT-ordered text items with inline formatting:

```
ID(1)        block_id     Always CrdtId(0,0)
Length4(2)   content      Main content subblock:
  Length4(1) items        Text items subblock:
    Length4(1) inner
      varuint  count
      [text_item * count]
  Length4(2) formats      Paragraph format entries:
    Length4(1) inner
      varuint  count
      [format_entry * count]
Length4(3)   position     Position subblock:
  float64    pos_x        Text block left edge X
  float64    pos_y        Text block top Y
Byte4(4)     width        Text block width
Length4(5)   extra        ⚡ Optional: LWW width update (newer firmware)
```

### Text Item

```
Length4(0) item          Item subblock:
  ID(2)    item_id       CrdtId for this item
  ID(3)    left_id       CRDT left neighbour
  ID(4)    right_id      CRDT right neighbour
  Byte4(5) deleted_len   Tombstone length (0 if alive)
  Length4(6) value        Optional value subblock:
    varuint  str_length   UTF-8 string length
    bool     is_ascii     Always true
    bytes    text         UTF-8 string content
    Byte4(2) format_code  Optional: inline formatting code
```

### Inline Formatting Codes

Stored as uint32 values in text items with empty text strings:

| Code | Meaning |
|------|---------|
| 1 | Bold start |
| 2 | Bold end |
| 3 | Italic start |
| 4 | Italic end |

Codes 3 and 4 (italic) are defined in the Kaitai spec but not observed in tested files. Codes 5/6 for strikethrough have not been found in the binary data; the tablet applies strikethrough as a rendering convention for `checkbox-checked` paragraph style.

### Paragraph Format Entry

```
CrdtId   char_id        Character ID at paragraph start (raw, no tag)
ID(1)    timestamp       LWW timestamp
Length4(2) style         Style subblock:
  uint8    constant      Always 17
  uint8    style_code    Paragraph style enum
```

### Paragraph Style Codes

| Code | Name | Rendering |
|------|------|-----------|
| 0 | Basic | Plain text |
| 1 | Plain | Plain text |
| 2 | Heading | Larger serif font |
| 3 | Bold | Bold text |
| 4 | Bullet | Bullet prefix (dot) |
| 5 | Bullet2 | Indented bullet |
| 6 | Checkbox | Unchecked box prefix |
| 7 | Checkbox Checked | Checked box prefix + line-through |
| 10 | Numbered | ⚡ Auto-incrementing number prefix (not in rmscene) |

Code 10 (numbered list) was discovered during this project's development. The Python rmscene library does not recognise it and falls back to plain text.

## CRDT Sequence Ordering

Items in CrdtSequence containers have left_id and right_id fields establishing a partial order. Reconstruction uses topological sort (Kahn's algorithm):

1. Build dependency graph: each item depends on its left neighbour; each item's right neighbour depends on it
2. Use sentinel values for sequence boundaries (CrdtId(0,0) = END_MARKER)
3. Repeatedly yield items with no remaining dependencies
4. Unknown neighbour IDs are treated as boundary sentinels

## Special Anchor IDs

Groups can reference text characters via anchor_id for Y positioning:

| CrdtId | Meaning |
|--------|---------|
| CrdtId(0, 281474976710654) | Top of page (0xFFFFFFFFFFFE) |
| CrdtId(0, 281474976710655) | Bottom of page (0xFFFFFFFFFFFF) |

These are 48-bit values requiring varuint implementations that support values above 2^32.

## TreeNode Anchor Fields

TreeNode blocks (0x02) have optional fields after the standard label/visibility:

```
LwwId(7)     anchor_id          Text character reference
LwwByte(8)   anchor_type        Anchor type
LwwFloat(9)  anchor_threshold   Threshold value
LwwFloat(10) anchor_origin_x    Horizontal offset for group positioning
```

Groups with anchor_id get `translate(anchor_origin_x, anchor_y)` transforms where `anchor_y` is derived from the referenced text paragraph's accumulated Y position.

## SceneInfo Extended Fields (0x0D)

After the standard fields (current_layer, background_visible, root_document_visible), additional subblocks contain viewport and layout data:

```
Length4(5)  viewport_size    8 bytes (2 * uint32?)
Length4(6)  unknown          40 bytes
Length4(7)  page_bounds      16 bytes (2 * float64)
Length4(8)  scroll_state     Variable length
```

## Companion Files

Each document directory contains:
- `{page-id}.rm`: binary stroke/text data (this format)
- `{doc-id}.content`: JSON metadata (page list, templates, tool state, textScale, fontName)
- `{doc-id}.metadata`: JSON document metadata (name, type, parent folder)

The `.content` file's `extraMetadata` contains last-used colours as ARGB codes (e.g. `LastShadingMarkerColorCode: 1075912220`).

## References

- [rmscene](https://github.com/ricklupton/rmscene): Python implementation (MIT)
- [remarkable_file_format](https://github.com/YakBarber/remarkable_file_format): Kaitai Struct spec
- [reMarkable-kaitai](https://github.com/matomatical/reMarkable-kaitai): alternative Kaitai spec
- [plasma.ninja](https://plasma.ninja/blog/devices/remarkable/binary/format/2017/12/26/reMarkable-lines-file-format.html): v5 format docs
- [remarkable.guide](https://remarkable.guide/tech/usb-web-interface.html): USB API docs

**[Back to README](../README.md)**
