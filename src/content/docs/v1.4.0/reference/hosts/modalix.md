---
title: SiMa host
sidebar:
  order: 3
slug: v1.4.0/reference/hosts/modalix
---

`modalix` is the host package of the SiMa host. A declaration names its host node by this type.

```d2 title="The modalix host and its ports"
# The modalix host and its ports, from its description.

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

block: "SiMa host (modalix)" {class: block}
p0: "cam0\nconnector bus" {class: bus}
block <-> p0
p1: "cam0.csi\ncsi input" {class: input}
p1 -> block
p2: "cam0.i2c\ni2c output" {class: output}
block -> p2
p3: "cam0.reset\ngpio output" {class: output}
block -> p3
p4: "cam0.frames\nframes output" {class: output}
block -> p4
p5: "cam0.frames.A\nframes output" {class: output}
block -> p5
p6: "cam0.frames.B\nframes output" {class: output}
block -> p6
p7: "cam1\nconnector bus" {class: bus}
block <-> p7
p8: "cam1.csi\ncsi input" {class: input}
p8 -> block
p9: "cam1.i2c\ni2c output" {class: output}
block -> p9
p10: "cam1.reset\ngpio output" {class: output}
block -> p10
p11: "cam1.frames\nframes output" {class: output}
block -> p11
p12: "cam1.frames.A\nframes output" {class: output}
block -> p12
p13: "cam1.frames.B\nframes output" {class: output}
block -> p13
```

## Connectors

| Host | Connector | CSI lanes | Lane rate, at most | Virtual channels |
|---|---|---|---|---|
| SiMa host | `cam0` | 2 | 1200 Mbps | 2 |
| SiMa host | `cam1` | 2 | 1200 Mbps | 2 |

## Ports

| Port | Type | Direction | Feeds | Attributes |
|---|---|---|---|---|
| `cam0` | connector | bus |  |  |
| `cam0.csi` | csi | input |  | `lanes` in `cam0_lanes`, `rate` in `cam0_rate`, `vcs` in `cam0_vcs`, `data_type` in `cam0_data_type`, `clock` in `cam0_clock` |
| `cam0.i2c` | i2c | output |  |  |
| `cam0.reset` | gpio | output |  |  |
| `cam0.frames` | frames | output |  |  |
| `cam0.frames.A` | frames | output |  |  |
| `cam0.frames.B` | frames | output |  |  |
| `cam1` | connector | bus |  |  |
| `cam1.csi` | csi | input |  | `lanes` in `cam1_lanes`, `rate` in `cam1_rate`, `vcs` in `cam1_vcs`, `data_type` in `cam1_data_type`, `clock` in `cam1_clock` |
| `cam1.i2c` | i2c | output |  |  |
| `cam1.reset` | gpio | output |  |  |
| `cam1.frames` | frames | output |  |  |
| `cam1.frames.A` | frames | output |  |  |
| `cam1.frames.B` | frames | output |  |  |

A node of this type takes the identity pin `serial`.

## Parameters

| Parameter | Kind | Values | Default | Unit | A declaration sets it |
|---|---|---|---|---|---|
| `cam0_lanes` | run | `2` | `2` |  | yes |
| `cam0_rate` | apply | `100 to 1200` | `1200` | `Mbps` | yes |
| `cam0_vcs` | run | `2` | `2` |  | yes |
| `cam0_clock` | run | `continuous` | `continuous` |  | yes |
| `cam0_formats` | run | `1` | `1` |  | yes |
| `cam0_isp_sizes` | run | `1920x1080, 2048x1080, 2432x2048` | `1920x1080` |  | yes |
| `cam0_data_type` | run | `43` | `43` |  | yes |
| `cam0_driver` | run | `nxs, kernel` | `nxs` |  | no NXS Hub feeds cam0, so nothing there is driven |
| `cam0_encoding` | run | `rgb8, mono8` | `rgb8` |  | yes |
| `cam0_frames_a_encoding` | run | `rgb8, mono8` | `rgb8` |  | yes |
| `cam0_frames_b_encoding` | run | `rgb8, mono8` | `rgb8` |  | yes |
| `cam1_lanes` | run | `2` | `2` |  | yes |
| `cam1_rate` | apply | `100 to 1200` | `1200` | `Mbps` | yes |
| `cam1_vcs` | run | `2` | `2` |  | yes |
| `cam1_clock` | run | `continuous` | `continuous` |  | yes |
| `cam1_formats` | run | `1` | `1` |  | yes |
| `cam1_isp_sizes` | run | `1920x1080, 2048x1080, 2432x2048` | `1920x1080` |  | yes |
| `cam1_data_type` | run | `43` | `43` |  | yes |
| `cam1_driver` | run | `nxs, kernel` | `nxs` |  | no NXS Hub feeds cam1, so nothing there is driven |
| `cam1_encoding` | run | `rgb8, mono8` | `rgb8` |  | yes |
| `cam1_frames_a_encoding` | run | `rgb8, mono8` | `rgb8` |  | yes |
| `cam1_frames_b_encoding` | run | `rgb8, mono8` | `rgb8` |  | yes |

## Programs

The host runs its programs by role: `setup`, `boot`, `up`, `recover`, `view`, `install`. `nxs host run view` opens a window per camera link on the display. `nxs host run install` installs the camera kernel package for the host's OS release, and `nxs install` runs it too.

## In a declaration

```yaml
nxs: "1.4"
nodes:
  host: {type: modalix}
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2}
connections:
  nxs-hub-cam0.csi: [host.cam0]
```

## Setup

[The deployment guide](../../../guides/deploy-modalix/) installs the tool, the kernel package and the assets on this host.

## Blocks it connects to

* [NXS Hub (maxim,max96792a)](../../blocks/max96792a/)
* [NXS Pod (nxs-pod)](../../blocks/nxs-pod/)
* [NXS Module (nxs-module)](../../blocks/nxs-module/)
* [Sony IMX335 cam personality (framos,imx335)](../../blocks/imx335/)
* [Sony IMX900 cam personality (framos,imx900)](../../blocks/imx900/)
