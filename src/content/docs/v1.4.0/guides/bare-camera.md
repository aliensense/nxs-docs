---
title: Camera head without an NXS Pod
sidebar:
  order: 10
slug: v1.4.0/guides/bare-camera
---

An IMX900 camera head behind its serializer on link A of an NXS Hub on CAM0, with no NXS Pod. You end with the head streaming on your Jetson or your SiMa.ai Modalix, which runs the head's program through the NXS Hub.

## You need

* A host set up with its deployment guide, [NVIDIA Jetson](../deploy-jetson/) or [SiMa.ai Modalix](../deploy-modalix/).
* An NXS Hub with its power lead.
* The flat cable between the NXS Hub and your host, a same-side one (Type A). An opposite-side cable short-circuits your host.
* An IMX900 camera head on a MAX96793 serializer board, with a coax.
* A keyboard and display, or a serial console, for the reboot.

## 1. Connect the hardware

The head rides link A, and link B stays empty.

:::caution[Make every connection cold]
Take out every power supply, the NXS Hub's first and then your host's, before you touch the flat cable, a coax or a camera head. A supply that is plugged in and switched off still counts as connected. It can destroy your host's camera inputs, as §5.1 of the [NXS Hub datasheet](https://aliensense.github.io/nxs-docs/hub/datasheet/) says.
:::

1. If the rig runs, park it with `nxs down`.
2. Pull the power lead of every NXS Hub on your host.
3. Shut your host down with `sudo poweroff`.
4. Take out your host's power supply.
5. Connect the head's serializer coax to link A of the NXS Hub.
6. Plug the NXS Hub into CAM0.
7. Connect your host's power supply.
8. Wait until your host has started.
9. Connect the NXS Hub's power lead. The head draws its power over the coax.

`nxs` calls a camera connector a port, `cam0` here, and a link `<port>/<link>`, such as `cam0/A`.

## 2. Copy the rig profile

Copy this guide's rig profile to your declaration and print it. The copy replaces the declaration you have, so move one you want to keep aside first:

```sh
cp /opt/aliensense/profiles/bare-head.yaml /etc/aliensense/suite.yaml
cat /etc/aliensense/suite.yaml
```

```yaml
# A bare head: an IMX900 head behind its serializer on link A of the NXS Hub on CAM0, with no NXS Pod.
# The host runs the head's image through the NXS Hub's window.
# Install: the NXS Hub on CAM0; an IMX900 head behind a serializer on link A.
# Guide: Camera head without an NXS Pod.
nxs: "1.4"
nodes:
  host:
    type: jetson
  nxs-hub-cam0:
    type: maxim,max96792a
    parameters:
      csi_lanes: 2
  ser-cam0-a:
    type: maxim,max96793
  camera-cam0-a:
    type: framos,imx900
    parameters:
      mode: mode6_1920x1080_raw10
  ros2:
    type: ros2
  enc-cam0-a:
    type: encoder
    parameters:
      codec: jpeg
connections:
  nxs-hub-cam0.csi:
  - host.cam0
  ser-cam0-a.gmsl:
  - nxs-hub-cam0.gmsl.A
  camera-cam0-a.csi:
  - ser-cam0-a.csi
  host.cam0.frames.A:
  - ros2.frames
  - enc-cam0-a.frames
  enc-cam0-a.encoded:
  - ros2.frames
```

The camera's `csi` connector joins the serializer's `csi` connector directly, where an NXS Pod's camera joins the NXS Pod's `head`. The last two connections draw link A's topics. Its frames feed the `ros2` node and a JPEG encoder, whose output feeds the `ros2` node too. The `host` node carries your host's type, `jetson` on a Jetson and `modalix` on a SiMa.ai Modalix.

## 3. Compose

```sh
nxs compose
```

```
…
cam0: <files> hold another boot table than the generation's
cam0: reboot needed
```

The boot table line names each boot file the port's table changes. On a Modalix they are `/boot/boot-0/nxs-cam0.dtbo`, `/boot/boot-1/nxs-cam0.dtbo` and `/boot/uboot.env`. On a Jetson they are the port's overlay under `/boot/camera-dtbos` and `/boot/extlinux/extlinux.conf`. Reboot:

```sh
sudo reboot
```

## 4. Check the port

After the reboot `nxsd` brings the port up and runs the head's program for the declared mode.

```sh
nxs describe cam0
```

```
cam0: link B reads not locked and is not in the declaration; nxs generate reads what rides it
cam0/A: framos,imx900 1920x1080 RAW10, up
cam0: NXS Hub maxim,max96792a
  alive yes
…
```

The first line names link B, which is empty on this rig, so it asks nothing of you. Link A is up in its declared mode. The NXS Hub's section follows the link's line, one row per value the port read.

:::note[A `camera controls` line in the journal]
On a Modalix the camera node follows the head's exposure and gain. The link's camera node says `camera controls: followed` in `journalctl -u nxsd`, or `not followed` with the reason. An unconfigured camera's line carries `nxs up cam0` under it.
:::

## 5. Watch the stream

In a terminal of your host's own desktop, run link A into a window. It opens there and not over ssh. `nxsd`'s camera node holds link A, and `nxssrc` attaches to it. `gst-launch-1.0` comes with `gstreamer1.0-tools`:

```sh
sudo apt install -y gstreamer1.0-tools
gst-launch-1.0 nxssrc port=cam0 link=A ! videoconvert ! autovideosink
```

A window shows link A's picture. Press Ctrl+C to end the pipeline. `nxsd` also publishes the link on the topics the profile draws, `image_raw`, `camera_info` and `image_raw/compressed` under `/nxs/cam0/A`. When you are done, park the port with `nxs down cam0`.

## Next steps

* Add an NXS Pod on link B, its samples and its time sync: [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/).
* Write a cam personality of your own for a head, here the IMX335: [Custom cam personality](../custom-camera/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
