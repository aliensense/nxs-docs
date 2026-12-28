---
title: WireSolver
sidebar:
  order: 2
slug: v1.4.0/guides/wiresolver
---

WireSolver is the model of the NXS software. You declare a rig in one file, `suite.yaml`, as blocks and the connections between their ports. The solver settles each physical connection from both ends and the blocks' laws, and the executor runs the result. The tool is `nxs`. This page shows the model on four rigs, each one change away from the one before.

## What it replaces

On an embedded Linux host a camera reaches your application through five layers. Each layer keeps its own copy of the camera's facts.

* The sensor's kernel driver holds the register tables of each mode and the controls for gain and exposure.
* The device tree names the sensor's address, the lanes of each CSI link and the link's rate.
* The media graph joins the sensor to the host's CSI receiver, and each pad's format must agree with the next.
* The host vendor's image processor runs the control loops with a tuning file.
* The application side is a GStreamer pipeline, a ROS 2 node and a launch file.

The lane count sits in the sensor's mode table and in each device tree endpoint. Nothing checks that the copies agree before the rig powers up. A disagreement shows at the bench as a receiver that sees no frame. So each combination of sensor, cable, deserializer and host is a bring-up of its own.

WireSolver keeps each fact in one place, the block it belongs to. A block is a type that describes itself, with its ports, its parameters, its laws and its programs. The host, an NXS Hub, an NXS Pod, a camera and a Click are blocks. The host package generates the device tree overlay from the solved rig, so no sensor needs a kernel driver of its own.

## Declare, solve, run

**Declare.** A node is one block placed in the declaration, with the parameters it pins. A connection joins a port of one node to a port of another, keyed by the port that feeds. A line between two connectors is one cable or board connector.

**Solve.** `nxs compose` runs the solver. It settles the attributes of each physical connection: the lanes, the lane rate, the virtual channels and the data type. A value pinned on both ends must agree. A value pinned on one end stands when the other end takes it, and the solver refuses it when it does not. An attribute that neither end pins takes the largest value both ends take.

Then each block's laws judge what the solver settled, such as the lane budget of an NXS Hub's output. A refusal names its place in the declaration and the line that fixes it, before any bus opens. `nxs compose` then compiles one graph image per port and records a generation.

**Run.** `nxsd`, the daemon, activates the current generation at boot and keeps the ports at it. The executor in `libnxs` runs each port's bring-up, then its tick every half second. `nxs up`, `nxs down` and `nxs describe` act on a port by hand. `nxs compose --rollback` activates the generation before the current one.

The rig ends at ROS 2 topics. Everything that reads a topic is your robot's own graph.

## 1. Four cameras on a Jetson

An NXS Hub is the GMSL deserializer board on a camera connector of the host, with two coax links, A and B. An NXS Pod is the sensor computer at the far end of a coax link. It carries a mikroBUS socket and a camera head connector. This rig has an NXS Hub on each of the Jetson's camera connectors and an IMX900 NXS Pod on each of the four links.

Its declaration is the rig profile `two-hubs-four-cameras`. These are the profile's lines for one camera, on link B of `cam0`, with the host and its NXS Hub:

```yaml
nxs: "1.4"
nodes:
  host:
    type: jetson
  nxs-hub-cam0:
    type: maxim,max96792a
    parameters:
      csi_lanes: 2
  ser-cam0-b:
    type: maxim,max96793
  nxs-pod-cam0-b:
    type: nxs-pod
    parameters:
      alias: 0x34
      door: 0x35
  camera-cam0-b:
    type: framos,imx900
    parameters:
      fps: 30
      mode: mode6_1920x1080_raw10
connections:
  nxs-hub-cam0.csi:
  - host.cam0
  ser-cam0-b.gmsl:
  - nxs-hub-cam0.gmsl.B
  nxs-pod-cam0-b.ser:
  - ser-cam0-b.csi
  camera-cam0-b.csi:
  - nxs-pod-cam0-b.head
```

Each connection is one cable or board connector. The first is the camera cable, which makes the host the owner of the NXS Hub's bus. The other three run from the NXS Hub through the serializer and the NXS Pod to the camera. The profile declares four such chains, then each link's frames into the `ros2` node and a JPEG encoder.

Copy the profile to your declaration and compose it. The copy replaces the declaration you have, so move one you want to keep aside first:

```sh
cp /opt/aliensense/profiles/two-hubs-four-cameras.yaml /etc/aliensense/suite.yaml
nxs compose
```

Reboot when it prints `reboot needed`. Once `nxs describe` shows both ports up, run `nxs compose` again. It puts the personality of the IAM20680 Click that the profile declares on its NXS Pod.

On the Jetson each NXS Hub's output solves 2 lanes at 2400 Mbps.

## 2. The same rig on a Modalix

The change is one line, the host node's type:

```yaml
  host:
    type: modalix
```

A Modalix connector carries 2 lanes at up to 1200 Mbps, so each NXS Hub's output solves 2 lanes at 1200 Mbps. The NXS Hub's program and the host's overlay both take the solved value, so the two ends cannot disagree.

The profile in the Modalix's assets already reads `type: modalix`, since `nxs install` types each rig profile for its host. Copy the Jetson's `/etc/aliensense/suite.yaml` to the Modalix instead, and compose it there:

```sh
nxs compose
```

```
/etc/aliensense/suite.yaml.nodes.host.type: jetson is the package of another host, and this host runs modalix
  - nodes.host.type: modalix
```

The first line is the fact, and the line under it is the one change. A pin the Modalix cannot take is refused the same way. A `csi_rate` of 1201 on `nxs-hub-cam0` reads `nxs-hub-cam0.csi.csi does not feed host.cam0.csi: rate: nxs-hub-cam0.csi_rate 1201 into host.cam0_rate, whose ceiling is 1200 Mbps`.

## 3. A Click added

A Click is a mikroBUS board with a sensor, on the NXS Pod's socket. The NXS Pod runs a personality for the Click and serves its samples in SI units.

The change is one node and two connections. Here an MS5611 barometer Click sits on the NXS Pod of link B on `cam1`:

```yaml
nodes:
  click-nxs-pod-cam1-b:
    type: ms5611
connections:
  click-nxs-pod-cam1-b.mikrobus:
  - nxs-pod-cam1-b.mikrobus
  nxs-pod-cam1-b.samples:
  - ros2.records
```

These are the lines the rig profile `one-hub-two-pods` declares for its own MS5611 Click. The first connection is the Click on the NXS Pod's socket. The second feeds the NXS Pod's samples to the `ros2` node.

1. Seat the Click on the NXS Pod of link B on `cam1`.
2. Write the lines into `/etc/aliensense/suite.yaml`.
3. Run `nxs compose`.

## 4. An NXS Camera on a link

A native head is a head that programs its own sensor and serves the capture cells of the map and its own description. An NXS Camera is a camera built on a native head, such as an image sensor that an FPGA runs. It answers the camera door alone, with no NXS Pod.

The change takes the NXS Pod out of link B on `cam0`. The camera node takes the NXS Camera's cam personality as its type, and its `csi` joins the link's serializer. Here the type is `acme,cam3`, the native head of the [Cam Personality Reference](../../reference/nxs-cam-personalities/):

```yaml
nodes:
  camera-cam0-b:
    type: acme,cam3
connections:
  camera-cam0-b.csi:
  - ser-cam0-b.csi
```

The node `nxs-pod-cam0-b` and its connection `nxs-pod-cam0-b.ser` leave the declaration. The camera's door answers at link B's camera alias, `0x35`, as the NXS Pod's camera door did. `nxs up` commits the stream off, the mode, the rate and the stream on at that door. The host uploads the NXS Camera nothing, and the NXS Hub's laws judge it as any camera.

1. Install the NXS Camera's cam personality with `nxs install ./<name>`.
2. Park the rig with `nxs down`.
3. Pull both NXS Hubs' power leads.
4. Shut your host down with `sudo poweroff`.
5. Take out your host's power supply, as §2.3 of the [Integration & Operation Manual](../../reference/nxs-integration-manual/#23-connecting-the-nxs-hub) says.
6. Connect the NXS Camera to link B of the NXS Hub on CAM0.
7. Connect your host's power supply.
8. Wait until your host has started.
9. Connect both NXS Hubs' power leads.
10. Write the lines into `/etc/aliensense/suite.yaml`.
11. Run `nxs compose`.
12. Reboot when it prints `reboot needed`.

## Next steps

* Read the words of the model: [Glossary](../../reference/nxs-glossary/).
* Read the declaration and the six actions in full: [Integration & Operation Manual](../../reference/nxs-integration-manual/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
