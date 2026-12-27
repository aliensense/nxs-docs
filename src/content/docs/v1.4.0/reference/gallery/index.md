---
title: Example gallery
sidebar:
  order: 0
slug: v1.4.0/reference/gallery
---

Each rig below is a profile the assets carry under `/opt/aliensense/profiles/`. `nxs install` types its host node as the host it installs on, so the copy runs on a Jetson and on a Modalix alike.

## A bare head

An IMX900 head behind its serializer on link A of the NXS Hub on CAM0, with no NXS Pod. The host runs the head's image through the NXS Hub's window.

```d2 title="The bare-head rig"
vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  owner: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  block: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  source: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  group: {style: {fill: "#fafafa"; stroke: "#999999"; font-size: 18}}
  video: {style: {stroke: "#3b5f8a"; stroke-width: 2}}
  control: {style: {stroke: "#2f7d3a"; stroke-width: 2; stroke-dash: 4}}
  records: {style: {stroke: "#b07a00"; stroke-width: 2}}
  value: {style: {stroke: "#1f6fd1"; stroke-width: 2; stroke-dash: 2}}
  law: {style: {stroke: "#999999"; stroke-width: 1}}
}

legend: "The declared graph of bare-head.yaml: every node with its ports and its parameters as written, every connection one line, from the port that feeds\ngreen: the host, the owner of its buses · blue: a block · amber: a source, a block whose every connection feeds\nsolid blue: video over csi and gmsl · dashed green: a control bus · amber: records over a mikroBUS socket · dotted blue: a value one block copies into another\na cable: one line between the blocks of its two connectors, each member pair it carries on it from the member that feeds, an arrowhead at each block a pair feeds" {
  near: top-center
  style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 16}
}

"host": "host · jetson · the host\nports: cam0 (connector, bus) · cam0.csi (csi, input) · cam0.i2c (i2c, output) · cam0.reset (gpio, output) · cam0.frames (frames, output) · cam0.frames.A (frames, output) · cam0.frames.B (frames, output) · cam1 (connector, bus) · cam1.csi (csi, input) · cam1.i2c (i2c, output) · cam1.reset (gpio, output) · cam1.frames (frames, output) · cam1.frames.A (frames, output) · cam1.frames.B (frames, output)" {class: owner}
"ros2": "ros2 · ros2\nports: frames (frames, input of many sources) · records (records, input of many sources)" {class: block}
"enc-cam0-a": "enc-cam0-a · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}

"port cam0": "Port cam0 · 1 camera · 3 blocks" {
  class: group
  direction: right
  "nxs-hub-cam0": "nxs-hub-cam0 · maxim,max96792a\nports: gmsl.A (gmsl, input) · gmsl.B (gmsl, input) · csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · mezz (connector, bus) · mezz.csi (csi, output) · mezz.i2c (i2c, input) · mezz.reset (gpio, input) · mezz.trigger (gpio, input) · trigger (gpio, input)\nparameters: csi_lanes = 2" {class: block}
  "ser-cam0-a": "ser-cam0-a · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "camera-cam0-a": "camera-cam0-a · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: mode = mode6_1920x1080_raw10" {class: block}
}

"port cam0"."nxs-hub-cam0" <-> "host": "csi.csi → cam0.csi · lanes 2 · rate 2400 Mbps · clock continuous · embedded 2 · pclk 12000 MHz\ncam0.i2c → csi.i2c\ncam0.reset → csi.reset" {class: video}
"port cam0"."ser-cam0-a" -> "port cam0"."nxs-hub-cam0": "gmsl → gmsl.A · rate 12 Gbps" {class: video}
"port cam0"."camera-cam0-a" <-> "port cam0"."ser-cam0-a": "csi.csi → csi.csi\ncsi.i2c → csi.i2c\ncsi.trigger → csi.trigger" {class: video}
"host" -> "ros2": "cam0.frames.A → frames" {class: control}
"host" -> "enc-cam0-a": "cam0.frames.A → frames" {class: control}
"enc-cam0-a" -> "ros2": "encoded → frames" {class: control}
```

Connect:

* The NXS Hub on CAM0.
* An IMX900 head behind a serializer on link A.

Declare it:

```sh
cp /opt/aliensense/profiles/bare-head.yaml /etc/aliensense/suite.yaml
nxs compose
```

[Camera head without an NXS Pod](../../guides/bare-camera/) goes through it step by step.

## A monochrome NXS Pod

A monochrome IMX900 NXS Pod on link A and a colour IMX900 NXS Pod on link B of the NXS Hub on CAM0:

* Free-running at 30 fps

Link A's camera pins its part, `chromacity: mono`, so link A publishes mono8 and link B rgb8.

```d2 title="The mono-pod rig"
vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  owner: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  block: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  source: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  group: {style: {fill: "#fafafa"; stroke: "#999999"; font-size: 18}}
  video: {style: {stroke: "#3b5f8a"; stroke-width: 2}}
  control: {style: {stroke: "#2f7d3a"; stroke-width: 2; stroke-dash: 4}}
  records: {style: {stroke: "#b07a00"; stroke-width: 2}}
  value: {style: {stroke: "#1f6fd1"; stroke-width: 2; stroke-dash: 2}}
  law: {style: {stroke: "#999999"; stroke-width: 1}}
}

legend: "The declared graph of mono-pod.yaml: every node with its ports and its parameters as written, every connection one line, from the port that feeds\ngreen: the host, the owner of its buses · blue: a block · amber: a source, a block whose every connection feeds\nsolid blue: video over csi and gmsl · dashed green: a control bus · amber: records over a mikroBUS socket · dotted blue: a value one block copies into another\na cable: one line between the blocks of its two connectors, each member pair it carries on it from the member that feeds, an arrowhead at each block a pair feeds" {
  near: top-center
  style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 16}
}

"host": "host · jetson · the host\nports: cam0 (connector, bus) · cam0.csi (csi, input) · cam0.i2c (i2c, output) · cam0.reset (gpio, output) · cam0.frames (frames, output) · cam0.frames.A (frames, output) · cam0.frames.B (frames, output) · cam1 (connector, bus) · cam1.csi (csi, input) · cam1.i2c (i2c, output) · cam1.reset (gpio, output) · cam1.frames (frames, output) · cam1.frames.A (frames, output) · cam1.frames.B (frames, output)" {class: owner}
"ros2": "ros2 · ros2\nports: frames (frames, input of many sources) · records (records, input of many sources)" {class: block}
"enc-cam0-a": "enc-cam0-a · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}
"enc-cam0-b": "enc-cam0-b · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}

"port cam0": "Port cam0 · 2 cameras · 7 blocks" {
  class: group
  direction: right
  "nxs-hub-cam0": "nxs-hub-cam0 · maxim,max96792a\nports: gmsl.A (gmsl, input) · gmsl.B (gmsl, input) · csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · mezz (connector, bus) · mezz.csi (csi, output) · mezz.i2c (i2c, input) · mezz.reset (gpio, input) · mezz.trigger (gpio, input) · trigger (gpio, input)\nparameters: csi_lanes = 2" {class: block}
  "ser-cam0-a": "ser-cam0-a · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "ser-cam0-b": "ser-cam0-b · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "nxs-pod-cam0-a": "nxs-pod-cam0-a · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x32 · door = 0x33" {class: block}
  "nxs-pod-cam0-b": "nxs-pod-cam0-b · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x34 · door = 0x35" {class: block}
  "camera-cam0-a": "camera-cam0-a · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: chromacity = mono · fps = 30 · mode = mode6_1920x1080_raw10" {class: block}
  "camera-cam0-b": "camera-cam0-b · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: fps = 30 · mode = mode6_1920x1080_raw10" {class: block}
}

"port cam0"."nxs-hub-cam0" <-> "host": "csi.csi → cam0.csi · lanes 2 · rate 2400 Mbps · clock continuous · embedded 2 · pclk 12000 MHz\ncam0.i2c → csi.i2c\ncam0.reset → csi.reset" {class: video}
"port cam0"."ser-cam0-a" -> "port cam0"."nxs-hub-cam0": "gmsl → gmsl.A · rate 12 Gbps" {class: video}
"port cam0"."nxs-pod-cam0-a" <-> "port cam0"."ser-cam0-a": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam0"."camera-cam0-a" <-> "port cam0"."nxs-pod-cam0-a": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"port cam0"."ser-cam0-b" -> "port cam0"."nxs-hub-cam0": "gmsl → gmsl.B · rate 12 Gbps" {class: video}
"port cam0"."nxs-pod-cam0-b" <-> "port cam0"."ser-cam0-b": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam0"."camera-cam0-b" <-> "port cam0"."nxs-pod-cam0-b": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"host" -> "ros2": "cam0.frames.A → frames" {class: control}
"host" -> "enc-cam0-a": "cam0.frames.A → frames" {class: control}
"enc-cam0-a" -> "ros2": "encoded → frames" {class: control}
"host" -> "ros2": "cam0.frames.B → frames" {class: control}
"host" -> "enc-cam0-b": "cam0.frames.B → frames" {class: control}
"enc-cam0-b" -> "ros2": "encoded → frames" {class: control}
```

Connect:

* The NXS Hub on CAM0.
* The monochrome IMX900 NXS Pod on link A, the colour one on link B.

Declare it:

```sh
cp /opt/aliensense/profiles/mono-pod.yaml /etc/aliensense/suite.yaml
nxs compose
```

[Monochrome and colour cameras on one NXS Hub](../../guides/mono-camera/) goes through it step by step.

## One NXS Hub, two NXS Pods

Two IMX900 NXS Pods on links A and B of the NXS Hub on CAM1:

* Frame-synced
* An IAM20680 Click on NXS Pod A and an MS5611 Click on NXS Pod B
* One gain for the pair

```d2 title="The one-hub-two-pods rig"
vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  owner: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  block: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  source: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  group: {style: {fill: "#fafafa"; stroke: "#999999"; font-size: 18}}
  video: {style: {stroke: "#3b5f8a"; stroke-width: 2}}
  control: {style: {stroke: "#2f7d3a"; stroke-width: 2; stroke-dash: 4}}
  records: {style: {stroke: "#b07a00"; stroke-width: 2}}
  value: {style: {stroke: "#1f6fd1"; stroke-width: 2; stroke-dash: 2}}
  law: {style: {stroke: "#999999"; stroke-width: 1}}
}

legend: "The declared graph of one-hub-two-pods.yaml: every node with its ports and its parameters as written, every connection one line, from the port that feeds\ngreen: the host, the owner of its buses · blue: a block · amber: a source, a block whose every connection feeds\nsolid blue: video over csi and gmsl · dashed green: a control bus · amber: records over a mikroBUS socket · dotted blue: a value one block copies into another\na cable: one line between the blocks of its two connectors, each member pair it carries on it from the member that feeds, an arrowhead at each block a pair feeds" {
  near: top-center
  style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 16}
}

"host": "host · jetson · the host\nports: cam0 (connector, bus) · cam0.csi (csi, input) · cam0.i2c (i2c, output) · cam0.reset (gpio, output) · cam0.frames (frames, output) · cam0.frames.A (frames, output) · cam0.frames.B (frames, output) · cam1 (connector, bus) · cam1.csi (csi, input) · cam1.i2c (i2c, output) · cam1.reset (gpio, output) · cam1.frames (frames, output) · cam1.frames.A (frames, output) · cam1.frames.B (frames, output)" {class: owner}
"ros2": "ros2 · ros2\nports: frames (frames, input of many sources) · records (records, input of many sources)" {class: block}
"enc-cam1-a": "enc-cam1-a · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}
"enc-cam1-b": "enc-cam1-b · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}

"port cam1": "Port cam1 · 2 cameras · 2 clicks · 9 blocks" {
  class: group
  direction: right
  "nxs-hub-cam1": "nxs-hub-cam1 · maxim,max96792a\nports: gmsl.A (gmsl, input) · gmsl.B (gmsl, input) · csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · mezz (connector, bus) · mezz.csi (csi, output) · mezz.i2c (i2c, input) · mezz.reset (gpio, input) · mezz.trigger (gpio, input) · trigger (gpio, input)\nparameters: csi_lanes = 2 · sync_source = fsync" {class: block}
  "ser-cam1-a": "ser-cam1-a · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "ser-cam1-b": "ser-cam1-b · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "nxs-pod-cam1-a": "nxs-pod-cam1-a · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x32 · door = 0x33" {class: block}
  "nxs-pod-cam1-b": "nxs-pod-cam1-b · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x34 · door = 0x35" {class: block}
  "camera-cam1-a": "camera-cam1-a · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: mode = mode6_1920x1080_raw10" {class: block}
  "click-nxs-pod-cam1-a": "click-nxs-pod-cam1-a · iam20680\nports: mikrobus (click, output)\nparameters: sample_rate = 100" {class: source}
  "camera-cam1-b": "camera-cam1-b · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: mode = mode6_1920x1080_raw10" {class: block}
  "click-nxs-pod-cam1-b": "click-nxs-pod-cam1-b · ms5611\nports: mikrobus (click, output)" {class: source}
}

"port cam1"."nxs-hub-cam1" <-> "host": "csi.csi → cam1.csi · lanes 2 · rate 2400 Mbps · clock continuous · embedded 2 · pclk 12000 MHz\ncam1.i2c → csi.i2c\ncam1.reset → csi.reset" {class: video}
"port cam1"."ser-cam1-a" -> "port cam1"."nxs-hub-cam1": "gmsl → gmsl.A · rate 12 Gbps" {class: video}
"port cam1"."nxs-pod-cam1-a" <-> "port cam1"."ser-cam1-a": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam1"."camera-cam1-a" <-> "port cam1"."nxs-pod-cam1-a": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"port cam1"."click-nxs-pod-cam1-a" -> "port cam1"."nxs-pod-cam1-a": "mikrobus → mikrobus" {class: records}
"port cam1"."ser-cam1-b" -> "port cam1"."nxs-hub-cam1": "gmsl → gmsl.B · rate 12 Gbps" {class: video}
"port cam1"."nxs-pod-cam1-b" <-> "port cam1"."ser-cam1-b": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam1"."camera-cam1-b" <-> "port cam1"."nxs-pod-cam1-b": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"port cam1"."click-nxs-pod-cam1-b" -> "port cam1"."nxs-pod-cam1-b": "mikrobus → mikrobus" {class: records}
"port cam1"."camera-cam1-a" -> "port cam1"."camera-cam1-b": "gain → gain_in" {class: value}
"host" -> "ros2": "cam1.frames.A → frames" {class: control}
"host" -> "enc-cam1-a": "cam1.frames.A → frames" {class: control}
"enc-cam1-a" -> "ros2": "encoded → frames" {class: control}
"host" -> "ros2": "cam1.frames.B → frames" {class: control}
"host" -> "enc-cam1-b": "cam1.frames.B → frames" {class: control}
"enc-cam1-b" -> "ros2": "encoded → frames" {class: control}
"port cam1"."nxs-pod-cam1-a" -> "ros2": "samples → records" {class: control}
"port cam1"."nxs-pod-cam1-b" -> "ros2": "samples → records" {class: control}
```

Connect:

* The NXS Hub on CAM1.
* An IMX900 NXS Pod on each link, the IAM20680 Click on link A's NXS Pod and the MS5611 Click on link B's.

Declare it:

```sh
cp /opt/aliensense/profiles/one-hub-two-pods.yaml /etc/aliensense/suite.yaml
nxs compose
```

[Multi-sensor dashboard on ROS 2](../../guides/multi-sensor-dashboard/) goes through it step by step.

## NXS Pod with a Click

An NXS Pod with an FXOS8700 Click on link A of the NXS Hub on CAM1, no camera.

```d2 title="The pod-with-click rig"
vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  owner: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  block: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  source: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  group: {style: {fill: "#fafafa"; stroke: "#999999"; font-size: 18}}
  video: {style: {stroke: "#3b5f8a"; stroke-width: 2}}
  control: {style: {stroke: "#2f7d3a"; stroke-width: 2; stroke-dash: 4}}
  records: {style: {stroke: "#b07a00"; stroke-width: 2}}
  value: {style: {stroke: "#1f6fd1"; stroke-width: 2; stroke-dash: 2}}
  law: {style: {stroke: "#999999"; stroke-width: 1}}
}

legend: "The declared graph of pod-with-click.yaml: every node with its ports and its parameters as written, every connection one line, from the port that feeds\ngreen: the host, the owner of its buses · blue: a block · amber: a source, a block whose every connection feeds\nsolid blue: video over csi and gmsl · dashed green: a control bus · amber: records over a mikroBUS socket · dotted blue: a value one block copies into another\na cable: one line between the blocks of its two connectors, each member pair it carries on it from the member that feeds, an arrowhead at each block a pair feeds" {
  near: top-center
  style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 16}
}

"host": "host · jetson · the host\nports: cam0 (connector, bus) · cam0.csi (csi, input) · cam0.i2c (i2c, output) · cam0.reset (gpio, output) · cam0.frames (frames, output) · cam0.frames.A (frames, output) · cam0.frames.B (frames, output) · cam1 (connector, bus) · cam1.csi (csi, input) · cam1.i2c (i2c, output) · cam1.reset (gpio, output) · cam1.frames (frames, output) · cam1.frames.A (frames, output) · cam1.frames.B (frames, output)" {class: owner}
"ros2": "ros2 · ros2\nports: frames (frames, input of many sources) · records (records, input of many sources)" {class: block}

"port cam1": "Port cam1 · 0 cameras · 1 click · 4 blocks" {
  class: group
  direction: right
  "nxs-hub-cam1": "nxs-hub-cam1 · maxim,max96792a\nports: gmsl.A (gmsl, input) · gmsl.B (gmsl, input) · csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · mezz (connector, bus) · mezz.csi (csi, output) · mezz.i2c (i2c, input) · mezz.reset (gpio, input) · mezz.trigger (gpio, input) · trigger (gpio, input)\nparameters: csi_lanes = 2" {class: block}
  "ser-cam1-a": "ser-cam1-a · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "nxs-pod-cam1-a": "nxs-pod-cam1-a · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x32 · door = 0x33" {class: block}
  "click-nxs-pod-cam1-a": "click-nxs-pod-cam1-a · fxos8700\nports: mikrobus (click, output)" {class: source}
}

"port cam1"."nxs-hub-cam1" <-> "host": "csi.csi → cam1.csi · lanes 2 · rate 2400 Mbps · clock continuous · embedded 2 · pclk 12000 MHz\ncam1.i2c → csi.i2c\ncam1.reset → csi.reset" {class: video}
"port cam1"."ser-cam1-a" -> "port cam1"."nxs-hub-cam1": "gmsl → gmsl.A · rate 12 Gbps" {class: video}
"port cam1"."nxs-pod-cam1-a" <-> "port cam1"."ser-cam1-a": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam1"."click-nxs-pod-cam1-a" -> "port cam1"."nxs-pod-cam1-a": "mikrobus → mikrobus" {class: records}
"port cam1"."nxs-pod-cam1-a" -> "ros2": "samples → records" {class: control}
```

Connect:

* The NXS Hub on CAM1.
* The NXS Pod on link A, the FXOS8700 Click on its mikroBUS socket.

Declare it:

```sh
cp /opt/aliensense/profiles/pod-with-click.yaml /etc/aliensense/suite.yaml
nxs compose
```

[Getting started with the NXS Pod](../../guides/unboxing/) goes through it step by step.

## Two NXS Hubs, four cameras

An NXS Hub on CAM0 and one on CAM1:

* An IMX900 NXS Pod on each of the four links
* Free-running at 30 fps
* An IAM20680 Click on the NXS Pod of CAM0's link A

```d2 title="The two-hubs-four-cameras rig"
vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  owner: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  block: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  source: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  group: {style: {fill: "#fafafa"; stroke: "#999999"; font-size: 18}}
  video: {style: {stroke: "#3b5f8a"; stroke-width: 2}}
  control: {style: {stroke: "#2f7d3a"; stroke-width: 2; stroke-dash: 4}}
  records: {style: {stroke: "#b07a00"; stroke-width: 2}}
  value: {style: {stroke: "#1f6fd1"; stroke-width: 2; stroke-dash: 2}}
  law: {style: {stroke: "#999999"; stroke-width: 1}}
}

legend: "The declared graph of two-hubs-four-cameras.yaml: every node with its ports and its parameters as written, every connection one line, from the port that feeds\ngreen: the host, the owner of its buses · blue: a block · amber: a source, a block whose every connection feeds\nsolid blue: video over csi and gmsl · dashed green: a control bus · amber: records over a mikroBUS socket · dotted blue: a value one block copies into another\na cable: one line between the blocks of its two connectors, each member pair it carries on it from the member that feeds, an arrowhead at each block a pair feeds" {
  near: top-center
  style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 16}
}

"host": "host · jetson · the host\nports: cam0 (connector, bus) · cam0.csi (csi, input) · cam0.i2c (i2c, output) · cam0.reset (gpio, output) · cam0.frames (frames, output) · cam0.frames.A (frames, output) · cam0.frames.B (frames, output) · cam1 (connector, bus) · cam1.csi (csi, input) · cam1.i2c (i2c, output) · cam1.reset (gpio, output) · cam1.frames (frames, output) · cam1.frames.A (frames, output) · cam1.frames.B (frames, output)" {class: owner}
"ros2": "ros2 · ros2\nports: frames (frames, input of many sources) · records (records, input of many sources)" {class: block}
"enc-cam0-a": "enc-cam0-a · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}
"enc-cam0-b": "enc-cam0-b · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}
"enc-cam1-a": "enc-cam1-a · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}
"enc-cam1-b": "enc-cam1-b · encoder\nports: frames (frames, input) · encoded (frames, output)\nparameters: codec = jpeg" {class: block}

"port cam0": "Port cam0 · 2 cameras · 1 click · 8 blocks" {
  class: group
  direction: right
  "nxs-hub-cam0": "nxs-hub-cam0 · maxim,max96792a\nports: gmsl.A (gmsl, input) · gmsl.B (gmsl, input) · csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · mezz (connector, bus) · mezz.csi (csi, output) · mezz.i2c (i2c, input) · mezz.reset (gpio, input) · mezz.trigger (gpio, input) · trigger (gpio, input)\nparameters: csi_lanes = 2" {class: block}
  "ser-cam0-a": "ser-cam0-a · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "ser-cam0-b": "ser-cam0-b · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "nxs-pod-cam0-a": "nxs-pod-cam0-a · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x32 · door = 0x33" {class: block}
  "nxs-pod-cam0-b": "nxs-pod-cam0-b · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x34 · door = 0x35" {class: block}
  "camera-cam0-a": "camera-cam0-a · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: fps = 30 · mode = mode6_1920x1080_raw10" {class: block}
  "click-nxs-pod-cam0-a": "click-nxs-pod-cam0-a · iam20680\nports: mikrobus (click, output)" {class: source}
  "camera-cam0-b": "camera-cam0-b · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: fps = 30 · mode = mode6_1920x1080_raw10" {class: block}
}

"port cam1": "Port cam1 · 2 cameras · 7 blocks" {
  class: group
  direction: right
  "nxs-hub-cam1": "nxs-hub-cam1 · maxim,max96792a\nports: gmsl.A (gmsl, input) · gmsl.B (gmsl, input) · csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · mezz (connector, bus) · mezz.csi (csi, output) · mezz.i2c (i2c, input) · mezz.reset (gpio, input) · mezz.trigger (gpio, input) · trigger (gpio, input)\nparameters: csi_lanes = 2" {class: block}
  "ser-cam1-a": "ser-cam1-a · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "ser-cam1-b": "ser-cam1-b · maxim,max96793\nports: csi (connector, bus) · csi.csi (csi, input) · csi.i2c (i2c, output) · csi.trigger (gpio, output) · gmsl (gmsl, output)" {class: block}
  "nxs-pod-cam1-a": "nxs-pod-cam1-a · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x32 · door = 0x33" {class: block}
  "nxs-pod-cam1-b": "nxs-pod-cam1-b · nxs-pod\nports: ser (connector, bus) · ser.csi (csi, output) · ser.i2c (i2c, input) · ser.trigger (gpio, input) · head (connector, bus) · head.csi (csi, input) · head.i2c (i2c, output) · head.reset (gpio, output) · head.trigger (gpio, output) · mikrobus (click, bus) · can (cyphal-can, bus) · serial (cyphal-serial, input) · alive (value, output) · samples (records, output)\nparameters: alias = 0x34 · door = 0x35" {class: block}
  "camera-cam1-a": "camera-cam1-a · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: fps = 30 · mode = mode6_1920x1080_raw10" {class: block}
  "camera-cam1-b": "camera-cam1-b · framos,imx900\nports: csi (connector, bus) · csi.csi (csi, output) · csi.i2c (i2c, input) · csi.reset (gpio, input) · csi.trigger (gpio, input) · line_time (value, output) · frame_period (value, output) · mode (value, output) · gain (value, output) · exposure (value, output) · state (value, output) · gain_in (value, input) · exposure_in (records, input)\nparameters: fps = 30 · mode = mode6_1920x1080_raw10" {class: block}
}

"port cam0"."nxs-hub-cam0" <-> "host": "csi.csi → cam0.csi · lanes 2 · rate 2400 Mbps · clock continuous · embedded 2 · pclk 12000 MHz\ncam0.i2c → csi.i2c\ncam0.reset → csi.reset" {class: video}
"port cam0"."ser-cam0-a" -> "port cam0"."nxs-hub-cam0": "gmsl → gmsl.A · rate 12 Gbps" {class: video}
"port cam0"."nxs-pod-cam0-a" <-> "port cam0"."ser-cam0-a": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam0"."camera-cam0-a" <-> "port cam0"."nxs-pod-cam0-a": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"port cam0"."click-nxs-pod-cam0-a" -> "port cam0"."nxs-pod-cam0-a": "mikrobus → mikrobus" {class: records}
"port cam0"."ser-cam0-b" -> "port cam0"."nxs-hub-cam0": "gmsl → gmsl.B · rate 12 Gbps" {class: video}
"port cam0"."nxs-pod-cam0-b" <-> "port cam0"."ser-cam0-b": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam0"."camera-cam0-b" <-> "port cam0"."nxs-pod-cam0-b": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"port cam1"."nxs-hub-cam1" <-> "host": "csi.csi → cam1.csi · lanes 2 · rate 2400 Mbps · clock continuous · embedded 2 · pclk 12000 MHz\ncam1.i2c → csi.i2c\ncam1.reset → csi.reset" {class: video}
"port cam1"."ser-cam1-a" -> "port cam1"."nxs-hub-cam1": "gmsl → gmsl.A · rate 12 Gbps" {class: video}
"port cam1"."nxs-pod-cam1-a" <-> "port cam1"."ser-cam1-a": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam1"."camera-cam1-a" <-> "port cam1"."nxs-pod-cam1-a": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"port cam1"."ser-cam1-b" -> "port cam1"."nxs-hub-cam1": "gmsl → gmsl.B · rate 12 Gbps" {class: video}
"port cam1"."nxs-pod-cam1-b" <-> "port cam1"."ser-cam1-b": "ser.csi → csi.csi\ncsi.i2c → ser.i2c\ncsi.trigger → ser.trigger" {class: video}
"port cam1"."camera-cam1-b" <-> "port cam1"."nxs-pod-cam1-b": "csi.csi → head.csi\nhead.i2c → csi.i2c\nhead.reset → csi.reset\nhead.trigger → csi.trigger" {class: video}
"host" -> "ros2": "cam0.frames.A → frames" {class: control}
"host" -> "enc-cam0-a": "cam0.frames.A → frames" {class: control}
"enc-cam0-a" -> "ros2": "encoded → frames" {class: control}
"host" -> "ros2": "cam0.frames.B → frames" {class: control}
"host" -> "enc-cam0-b": "cam0.frames.B → frames" {class: control}
"enc-cam0-b" -> "ros2": "encoded → frames" {class: control}
"host" -> "ros2": "cam1.frames.A → frames" {class: control}
"host" -> "enc-cam1-a": "cam1.frames.A → frames" {class: control}
"enc-cam1-a" -> "ros2": "encoded → frames" {class: control}
"host" -> "ros2": "cam1.frames.B → frames" {class: control}
"host" -> "enc-cam1-b": "cam1.frames.B → frames" {class: control}
"enc-cam1-b" -> "ros2": "encoded → frames" {class: control}
"port cam0"."nxs-pod-cam0-a" -> "ros2": "samples → records" {class: control}
```

Connect:

* An NXS Hub on CAM0 and one on CAM1.
* An IMX900 NXS Pod on each link.
* The IAM20680 Click on the NXS Pod of CAM0's link A.

Declare it:

```sh
cp /opt/aliensense/profiles/two-hubs-four-cameras.yaml /etc/aliensense/suite.yaml
nxs compose
```

[Four cameras on two NXS Hubs](../../guides/four-cameras/) goes through it step by step.
