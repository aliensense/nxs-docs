---
title: Encoder (encoder)
sidebar:
  order: 2
slug: v1.3.0/reference/blocks/encoder
---

`encoder` encodes a camera link's frames. Its `frames` input takes a host's frames output, and its `encoded` output feeds `ros2.frames`.

```d2 title="The encoder block and its ports"
# The encoder block and its ports, from its description.

vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  block: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 16; bold: true}}
  input: {style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  output: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  bus: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  value: {style: {fill: "#ffffff"; stroke: "#1f6fd1"; stroke-width: 1; stroke-dash: 2; font-size: 13}}
}

block: "Encoder\nencoder" {class: block}
p0: "frames\nframes input" {class: input}
p0 -> block
p1: "encoded\nframes output" {class: output}
block -> p1
```

## Ports

| Port | Type | Direction | Feeds | Attributes |
|---|---|---|---|---|
| `frames` | frames | input |  |  |
| `encoded` | frames | output |  |  |

## Parameters

| Parameter | Kind | Values | Default | Unit | A declaration sets it |
|---|---|---|---|---|---|
| `frames_encoding` | run | `nv12, rgb8, mono8` | `nv12` |  | yes |
| `encoded_encoding` | run | `h264, mjpeg` | `h264` |  | yes |
| `codec` | run | `auto, h264, jpeg` | `auto` |  | yes |
| `bitrate` | run | `0 to 4294967` | `0` | `kbps` | yes |
| `jpeg_quality` | run | `1 to 100` | `85` |  | yes |

## Programs

The encoder runs no program of its own. Drawn on a host's frames output, it is a consumer of that link's root, and its row starts the encoder program.

## In a declaration

The node and the connections that join it, as the shipped rig profiles write them:

```yaml
nxs: "1.3"
nodes:
  enc-cam0-a: {type: encoder, parameters: {codec: jpeg}}
connections:
  host.cam0.frames.A: [enc-cam0-a.frames]
  enc-cam0-a.encoded: [ros2.frames]
```

## See also

* [The blocks](../)
* [`nxs describe`](../../nxs-host-interface/) prints this document for `nxs describe encoder`.
