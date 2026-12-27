---
title: Generic Linux host
sidebar:
  order: 2
slug: v1.4.0/reference/hosts/linux
---

`linux` is the host package of the generic Linux host. A declaration names its host node by this type.

```d2 title="The linux host and its ports"
# The linux host and its ports, from its description.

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

block: "Generic Linux host (linux)" {class: block}
p0: "i2c-<N>\ni2c output" {class: bus}
block -> p0
p1: "can<N>\ncyphal-can bus" {class: bus}
block <-> p1
p2: "tty<name>\ncyphal-serial output" {class: bus}
block -> p2
```

## Connectors

The host offers no camera connector of its own.

## Ports

| Port | Type | Direction | Feeds | Attributes |
|---|---|---|---|---|
| `i2c-<N>` | i2c | output | | a bus by its device name |
| `can<N>` | cyphal-can | bus | | a bus by its device name |
| `tty<name>` | cyphal-serial | output | | `baud` in `<port>_baud` |

A node of this type takes the identity pin `serial`.

## Parameters

The host takes no parameter.

## Programs

The host runs its programs by role: `up`, `view`, `install`. `nxs host run view` opens a window per camera link on the display. A colour link's window ends at its start, since `nxssrc` hands on no `bayer_rggb8`. `nxs host run install` installs the host's system files, and `nxs install` runs it too.

## In a declaration

```yaml
nxs: "1.4"
nodes:
  host: {type: linux}
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2}
connections:
  nxs-hub-cam0.csi: [host.cam0]
```

## Blocks it connects to

* [NXS Hub (maxim,max96792a)](../../blocks/max96792a/)
* [NXS Pod (nxs-pod)](../../blocks/nxs-pod/)
* [NXS Module (nxs-module)](../../blocks/nxs-module/)
* [Sony IMX335 cam personality (framos,imx335)](../../blocks/imx335/)
* [Sony IMX900 cam personality (framos,imx900)](../../blocks/imx900/)
