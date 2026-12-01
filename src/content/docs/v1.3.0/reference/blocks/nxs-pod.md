---
title: NXS Pod (nxs-pod)
sidebar:
  order: 14
slug: v1.3.0/reference/blocks/nxs-pod
---

The NXS Pod is a sensor computer with a mikroBUS socket and a camera head or none. It runs a click personality for the Click on its socket and a cam personality for the head on its `head` connector.

```d2 title="The nxs-pod block and its ports"
# The nxs-pod block and its ports, from its description.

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

block: "NXS Pod\nnxs-pod" {class: block}
p0: "ser\nconnector bus" {class: bus}
block <-> p0
p1: "ser.csi\ncsi output" {class: output}
block -> p1
p2: "ser.i2c\ni2c input" {class: input}
p2 -> block
p3: "ser.trigger\ngpio input" {class: input}
p3 -> block
p4: "head\nconnector bus" {class: bus}
block <-> p4
p5: "head.csi\ncsi input" {class: input}
p5 -> block
p6: "head.i2c\ni2c output" {class: output}
block -> p6
p7: "head.reset\ngpio output" {class: output}
block -> p7
p8: "head.trigger\ngpio output" {class: output}
block -> p8
p9: "mikrobus\nclick bus" {class: bus}
block <-> p9
p10: "can\ncyphal-can bus" {class: bus}
block <-> p10
p11: "serial\ncyphal-serial input" {class: input}
p11 -> block
p12: "alive\nvalue output" {class: value}
block -> p12
p13: "samples\nrecords output" {class: output}
block -> p13
```

## Ports

| Port | Type | Direction | Feeds | Attributes |
|---|---|---|---|---|
| `ser` | connector | bus |  |  |
| `ser.csi` | csi | output |  |  |
| `ser.i2c` | i2c | input |  |  |
| `ser.trigger` | gpio | input |  |  |
| `head` | connector | bus |  |  |
| `head.csi` | csi | input |  |  |
| `head.i2c` | i2c | output |  |  |
| `head.reset` | gpio | output |  |  |
| `head.trigger` | gpio | output |  |  |
| `mikrobus` | click | bus |  |  |
| `can` | cyphal-can | bus |  |  |
| `serial` | cyphal-serial | input |  |  |
| `alive` | value | output |  |  |
| `samples` | records | output |  |  |

A node of this type takes the identity pins `address`, `serial` and `firmware`.

## Parameters

The parameters are the NXS Pod's own, read from a live NXS Pod: `nxs describe <nxs-pod>` prints them.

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
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
connections:
  nxs-pod-cam0-a.ser: [ser-cam0-a.csi]
  camera-cam0-a.csi: [nxs-pod-cam0-a.head]
```

## See also

* [The blocks](../)
* [`nxs describe`](../../nxs-host-interface/) prints this document for `nxs describe nxs-pod`.
