---
title: Choosing a host and a rig
sidebar:
  order: 3
slug: v1.4.0/guides/getting-started
---

Pick your host and the rig you build first. At the end you know which deployment guide to follow and which rig guide comes after it. [WireSolver](../wiresolver/) shows how each rig below is declared, solved and run.

## You need

* An NVIDIA Jetson Orin Nano developer kit or a SiMa.ai Modalix developer kit.
* An NXS Hub and an NXS Pod, or the parts of one of the rigs below.

## 1. Choose your host

Both hosts take the same declarations and commands, and a step that is one host's says so. A port is a camera connector, `cam0` or `cam1`, and its lanes and lane rate decide the modes and rates its NXS Hub delivers.

| Host | Image | Ports | Deployment guide |
|---|---|---|---|
| NVIDIA Jetson Orin Nano developer kit | JetPack 7.2.1 | `cam0` with 2 lanes and `cam1` with 2 or 4 lanes, up to 2400 Mbps a lane | [NVIDIA Jetson deployment guide](../deploy-jetson/) |
| SiMa.ai Modalix developer kit | SiMa's eLxr image, release 2.1.3 | `cam0` and `cam1` with 2 lanes each, up to 1200 Mbps a lane | [SiMa.ai Modalix deployment guide](../deploy-modalix/) |

On a host with `nxs` and its assets installed, `nxs` describes either host. Skip this command until yours is set up:

```sh
nxs describe modalix
```

```
modalix: SiMa
  connector cam0
    port cam0.csi: csi input (lanes in cam0_lanes, rate in cam0_rate, vcs in cam0_vcs, data_type in cam0_data_type, clock in cam0_clock)
    port cam0.i2c: i2c output
    port cam0.reset: gpio output
…
  parameter cam0_lanes: 2, default 2 (run)
  parameter cam0_rate: 100..1200 Mbps, default 1200 (apply)
…
```

Each `connector cam` line is a camera connector with its CSI lanes, its I²C bus and its reset line. The parameters of its `csi` give its lanes and its lane rate, 1200 Mbps at most here. `nxs describe jetson` prints the Jetson's ports the same way.

## 2. Choose your rig

Pick the rig that matches your hardware:

| Rig | What you learn | Rig profile | Guide |
|---|---|---|---|
| One NXS Pod with an FXOS8700 Click on one NXS Hub | First samples, the declaration, a parameter | `pod-with-click` | [Getting started with the NXS Pod](../unboxing/) |
| Two IMX900 NXS Pods with two Clicks on one NXS Hub | Frame sync, one gain for the pair, Foxglove | `one-hub-two-pods` | [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/) |
| The same two NXS Pods, streaming | Both links in GStreamer pipelines of your own | `one-hub-two-pods` | [A camera link in a GStreamer pipeline](../gstreamer-pipeline/) |
| Four IMX900 NXS Pods on two NXS Hubs | Two ports from one declaration, on either host | `two-hubs-four-cameras` | [WireSolver](../wiresolver/), with the rig connected as below |

The assets carry two more rig profiles. `mono-pod` declares a monochrome and a colour IMX900 NXS Pod on one NXS Hub. `bare-head` declares an IMX900 head on a link with no NXS Pod. Each profile's first lines say what connects to what. Connect a rig cold, as §2.3 of the [Integration & Operation Manual](../../reference/nxs-integration-manual/#23-connecting-the-nxs-hub) says.

For a sensor that `nxs` does not ship, write a personality from its datasheet. The [Click Personality Reference](../../reference/nxs-click-personalities/) covers a Click, and the [Cam Personality Reference](../../reference/nxs-cam-personalities/) a camera head.

## Next steps

* Set up your host: [NVIDIA Jetson deployment guide](../deploy-jetson/) or [SiMa.ai Modalix deployment guide](../deploy-modalix/).
* Then build your first rig: [Getting started with the NXS Pod](../unboxing/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
