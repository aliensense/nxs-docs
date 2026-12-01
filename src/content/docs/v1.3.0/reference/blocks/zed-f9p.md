---
title: ZED-F9P click personality (zed_f9p)
sidebar:
  order: 16
slug: v1.3.0/reference/blocks/zed-f9p
---

`zed_f9p` is the click personality of the u-blox ZED-F9P multi-band RTK GNSS receiver. An NXS Pod runs it for the Click on its mikroBUS socket. Its Click is [mikroe.com/gnss-rtk-click](https://www.mikroe.com/gnss-rtk-click).

```d2 title="The zed_f9p block and its ports"
# The zed_f9p block and its ports, from its description.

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

block: "ZED-F9P click personality\nzed_f9p" {class: block}
p0: "mikrobus\nclick output" {class: output}
block -> p0
```

## Ports

| Port | Type | Direction | Feeds | Attributes |
|---|---|---|---|---|
| `mikrobus` | click | output |  |  |

## Parameters

| Parameter | Kind | Values | Default | Unit | A declaration sets it |
|---|---|---|---|---|---|
| `rate` | run | `1, 2, 5, 10` | `1` | `Hz` | yes |
| `stream` | gate | `off, on` | `off` |  | the run state, which no declaration sets |

## Programs

A Click runs through its NXS Pod's programs. `nxs <click> run view` prints its samples.

## In a declaration

The node and the connections that join it, as the shipped rig profiles write them:

```yaml
nxs: "1.3"
nodes:
  click-nxs-pod-cam0-a: {type: zed_f9p}
connections:
  click-nxs-pod-cam0-a.mikrobus: [nxs-pod-cam0-a.mikrobus]
```

## See also

* [The blocks](../)
* [`nxs describe`](../../nxs-host-interface/) prints this document for `nxs describe zed_f9p`.
