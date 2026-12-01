---
title: NXS Module (nxs-module)
sidebar:
  order: 13
slug: v1.3.0/reference/blocks/nxs-module
---

An NXS Module is a compute module that serves the NXS map at its NXS Pod door. It takes the NXS Hub's stream on its `mezz.csi` input and runs the NXS Hub over its `mezz.i2c` bus when it owns the NXS Hub.

```d2 title="The nxs-module block and its ports"
# The nxs-module block and its ports, from its description.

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

block: "NXS Module\nnxs-module" {class: block}
p0: "mezz\nconnector bus" {class: bus}
block <-> p0
p1: "mezz.csi\ncsi input" {class: input}
p1 -> block
p2: "mezz.i2c\ni2c bus" {class: bus}
block <-> p2
p3: "mezz.reset\ngpio output" {class: output}
block -> p3
p4: "mezz.trigger\ngpio output" {class: output}
block -> p4
p5: "csi\nconnector bus" {class: bus}
block <-> p5
p6: "csi.csi\ncsi input" {class: input}
p6 -> block
p7: "csi.i2c\ni2c output" {class: output}
block -> p7
p8: "csi.reset\ngpio output" {class: output}
block -> p8
p9: "csi.trigger\ngpio output" {class: output}
block -> p9
p10: "serial\ncyphal-serial input" {class: input}
p10 -> block
p11: "can\ncyphal-can bus" {class: bus}
block <-> p11
p12: "usb\nusb output" {class: output}
block -> p12
p13: "i2c\ni2c input" {class: input}
p13 -> block
```

## Ports

| Port | Type | Direction | Feeds | Attributes |
|---|---|---|---|---|
| `mezz` | connector | bus |  |  |
| `mezz.csi` | csi | input |  | `lanes` in `mezz_lanes`, `rate` in `mezz_rate`, `vcs` in `mezz_vcs`, `data_type` in `mezz_data_type` |
| `mezz.i2c` | i2c | bus |  |  |
| `mezz.reset` | gpio | output |  |  |
| `mezz.trigger` | gpio | output |  |  |
| `csi` | connector | bus |  |  |
| `csi.csi` | csi | input |  |  |
| `csi.i2c` | i2c | output |  |  |
| `csi.reset` | gpio | output |  |  |
| `csi.trigger` | gpio | output |  |  |
| `serial` | cyphal-serial | input |  |  |
| `can` | cyphal-can | bus |  |  |
| `usb` | usb | output |  |  |
| `i2c` | i2c | input |  |  |

A node of this type takes the identity pins `address`, `serial`, `firmware` and `node_id`.

## Parameters

| Parameter | Kind | Values | Default | Unit | A declaration sets it |
|---|---|---|---|---|---|
| `mezz_lanes` | run | `2` | `2` |  | yes |
| `mezz_rate` | run | `2400` | `2400` | `Mbps` | yes |
| `mezz_vcs` | run | `2` | `2` |  | yes |
| `mezz_data_type` | run | `RAW10` | `RAW10` |  | yes |
| `mezz_phases` | run | `rggb, grbg, gbrg, bggr` | `rggb` |  | yes |
| `mezz_formats` | run | `1` | `1` |  | yes |
| `mezz_width` | run | `96 to 2688` | `96` |  | yes |
| `mezz_height` | run | `32 to 4094` | `32` |  | yes |

## Programs

The NXS Pod's programs run by `nxs <node> run <program>`. Its own trailer names `upload` and `firmware`. The NXS Pod package adds the others.

| Program | What it does | Arguments |
|---|---|---|
| `upload` | Compile a personality and land it: a click personality runs, a cam personality lands in its camera socket. | `<personality> [--param KEY=VALUE ...]` |
| `firmware` | Replace the NXS Pod's firmware with a signed image through its update path. | `<image> [--allow-downgrade]` |
| `identify` | Light the status LED for 10 s. |  |
| `reboot` | Cold-reset the NXS Pod. A staged update swaps in. |  |
| `confirm` | Keep the running firmware past the next reset. |  |
| `bootloader` | Reboot into the bootloader's serial recovery and hold there. |  |
| `view` | Print the NXS Pod's samples in SI. | `[--count N] [--hz HZ] [--json] ...` |
| `calibrate` | Solve the NXS Pod's calibration and apply it, unsaved. | `gyro\|accel\|mag\|encoder-zero\|show\|reset ...` |
| `save` | Keep the calibration in effect as the record every bring-up applies. |  |
| `discard` | Apply the saved calibration again in place of an unsaved one. |  |
| `commission` | The NXS Pod's Cyphal node-ID, subject-IDs and CAN bus, kept across resets. | `[--node-id N] [--subject NAME=ID] ...` |
| `check` | Prove a door against the description it serves. | `[--json]` |

## In a declaration

The node and the connections that join it, as the shipped rig profiles write them:

```yaml
nxs: "1.3"
nodes:
  module-cam0: {type: nxs-module}
connections:
  module-cam0.mezz: [nxs-hub-cam0.mezz]
```

## See also

* [The blocks](../)
* [`nxs describe`](../../nxs-host-interface/) prints this document for `nxs describe nxs-module`.
