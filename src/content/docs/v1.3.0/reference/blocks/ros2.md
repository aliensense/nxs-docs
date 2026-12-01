---
title: ROS 2 node (ros2)
sidebar:
  order: 15
slug: v1.3.0/reference/blocks/ros2
---

`ros2` publishes on ROS 2 what a declaration draws into it. A link drawn into its `frames` input runs the link's camera node, and an encoder's output drawn there runs an encoded node. An NXS Pod's `samples` drawn into its `records` input runs that NXS Pod's sample bridge.

```d2 title="The ros2 block and its ports"
# The ros2 block and its ports, from its description.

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

block: "ROS 2 node\nros2" {class: block}
p0: "frames\nframes input" {class: input}
p0 -> block
p1: "records\nrecords input" {class: input}
p1 -> block
```

## Ports

| Port | Type | Direction | Feeds | Attributes |
|---|---|---|---|---|
| `frames` | frames | input |  |  |
| `records` | records | input |  |  |

## Parameters

| Parameter | Kind | Values | Default | Unit | A declaration sets it |
|---|---|---|---|---|---|
| `topic_base` | run | `nxs` | `nxs` |  | yes |

## Programs

`nxs install ros2` runs its program `install`, which installs ROS 2 where it is absent and builds the camera node in it.

## In a declaration

The node and the connections that join it, as the shipped rig profiles write them:

```yaml
nxs: "1.3"
nodes:
  ros2: {type: ros2}
connections:
  host.cam0.frames.A: [ros2.frames]
```

## See also

* [The blocks](../)
* [`nxs describe`](../../nxs-host-interface/) prints this document for `nxs describe ros2`.
