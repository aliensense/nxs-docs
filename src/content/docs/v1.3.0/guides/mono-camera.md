---
title: Monochrome and colour cameras on one NXS Hub
sidebar:
  order: 9
slug: v1.3.0/guides/mono-camera
---

A monochrome and a colour IMX900 camera NXS Pod on one NXS Hub on CAM0. You end with two ROS 2 image topics at 30 fps, `mono8` from link A and `rgb8` from link B.

## You need

* A host set up with its deployment guide, [NVIDIA Jetson](../deploy-jetson/) or [SiMa.ai Modalix](../deploy-modalix/).
* ROS 2 on the host, which `nxs install` of the deployment guide installs. On JetPack 6.2.1, read `humble` for `jazzy` in every command.
* One NXS Hub with its power lead.
* A monochrome and a colour IMX900 camera NXS Pod with a coax each.
* A keyboard and display, or a serial console, for the reboot.

## 1. Connect the hardware

:::caution[Make every connection cold]
Take out both power supplies, the NXS Hub's first and then your host's, before you touch the flat cable or a coax. A supply that is plugged in but switched off still counts as connected, and it can destroy your host's camera inputs. Use a same-side flat cable (Type A) only, since an opposite-side one short-circuits your host. Power up the host first and the NXS Hub last, and power down the other way round ([NXS Hub datasheet, §5.1](../../hub/datasheet/#51-power-sequencing)).
:::

1. If the rig runs, park it with `nxs down`.
2. Pull the power lead of every NXS Hub on your host.
3. Shut your host down with `sudo poweroff`, then take out its power supply.
4. Connect the monochrome NXS Pod to link A of the NXS Hub, and the colour NXS Pod to link B.
5. Plug the NXS Hub into CAM0.
6. Connect your host's power supply and wait until the host has started.
7. Connect the NXS Hub's power lead. The NXS Pods draw their power over the coax.

## 2. Declare the rig

Copy this guide's rig profile to your declaration and print it:

```sh
cp /opt/aliensense/profiles/mono-pod.yaml /etc/aliensense/suite.yaml
cat /etc/aliensense/suite.yaml
```

```yaml
# A monochrome NXS Pod: a monochrome IMX900 NXS Pod on link A and a colour IMX900 NXS Pod on link B of the NXS Hub
# on CAM0, free-running at 30 fps. Link A's camera pins its part, `chromacity: mono`, so link A
# publishes mono8 and link B rgb8.
# Install: the NXS Hub on CAM0; the monochrome IMX900 NXS Pod on link A, the colour one on link B.
# Guide: Monochrome and colour cameras on one NXS Hub.
nxs: "1.3"
nodes:
  host:
    type: jetson
  nxs-hub-cam0:
    type: maxim,max96792a
    parameters:
      csi_lanes: 2
  ser-cam0-a:
    type: maxim,max96793
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters:
      alias: 0x32
      door: 0x33
  camera-cam0-a:
    type: framos,imx900
    parameters:
      chromacity: mono
      fps: 30
      mode: mode6_1920x1080_raw10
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
  ros2:
    type: ros2
  enc-cam0-a:
    type: encoder
    parameters:
      codec: jpeg
  enc-cam0-b:
    type: encoder
    parameters:
      codec: jpeg
connections:
  nxs-hub-cam0.csi:
  - host.cam0
  ser-cam0-a.gmsl:
  - nxs-hub-cam0.gmsl.A
  nxs-pod-cam0-a.ser:
  - ser-cam0-a.csi
  camera-cam0-a.csi:
  - nxs-pod-cam0-a.head
  ser-cam0-b.gmsl:
  - nxs-hub-cam0.gmsl.B
  nxs-pod-cam0-b.ser:
  - ser-cam0-b.csi
  camera-cam0-b.csi:
  - nxs-pod-cam0-b.head
  host.cam0.frames.A:
  - ros2.frames
  - enc-cam0-a.frames
  enc-cam0-a.encoded:
  - ros2.frames
  host.cam0.frames.B:
  - ros2.frames
  - enc-cam0-b.frames
  enc-cam0-b.encoded:
  - ros2.frames
```

The first key, `nxs`, names the release the file is written for. The last connections draw the topics. Each link's frames feed the `ros2` node and a JPEG encoder, whose output feeds the `ros2` node too. So each link publishes `image_raw` and `image_raw/compressed`. The `host` node carries your host's type, `jetson` on a Jetson and `modalix` on a SiMa.ai Modalix.

With the NXS Hub on CAM1, write `cam1` for `cam0` in every command, and everywhere in the copied file before `nxs compose`. Apply the file:

```sh
nxs compose
```

```
…
cam0: reboot needed
```

The profile pins `chromacity: mono` on link A's camera node, since the IMX900 personality declares the colour part. `nxsd` brings the port up at boot. Reboot:

```sh
sudo reboot
```

## 3. Check the parts

```sh
nxs describe cam0
```

```
cam0/A: framos,imx900 1920x1080 RAW10, up
cam0/B: framos,imx900 1920x1080 RAW10, up
cam0: NXS Hub maxim,max96792a
…
cam0: link A camera door @0x33
  state READY
  mode mode6_1920x1080_raw10
cam0: link B camera door @0x35
  state READY
  mode mode6_1920x1080_raw10
…
```

Both links are up in the declared mode, and each camera door reads `READY`. The next step reads each link's part from its frame encoding.

## 4. Read the frame encodings

On a Jetson, source `/opt/ros/jazzy/setup.bash` in the new shell first. Export `FASTDDS_BUILTIN_TRANSPORTS=UDPv4` there too where the shell is another user's than `nxsd`'s, because Fast DDS's shared memory does not cross users. Two hosts on one subnet read each other's `/nxs/cam0` topics, under the same names, unless each host has its own `ROS_DOMAIN_ID`. Export your host's in this shell too. Press Ctrl+C to stop the rate count.

```sh
for l in A B; do ros2 topic echo --once --field encoding /nxs/cam0/$l/image_raw; done
ros2 topic hz /nxs/cam0/A/image_raw --window 300
```

```
mono8
rgb8
average rate: 30.008
```

Link A publishes `mono8` and link B `rgb8`, and the monochrome link runs at 30 Hz.

## 5. Park the port

```sh
nxs down cam0
```

```
…
cam0: parked
```

The NXS Hub's output gates off and each NXS Pod parks its camera. `nxs up cam0`, or the next boot, brings the port back.

## Next steps

* Run four cameras on two NXS Hubs: [Four cameras on two NXS Hubs](../four-cameras/).
* Run a camera head on a link with no NXS Pod: [Camera head without an NXS Pod](../bare-camera/).
