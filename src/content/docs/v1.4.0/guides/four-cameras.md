---
title: Four cameras on two NXS Hubs
sidebar:
  order: 8
slug: v1.4.0/guides/four-cameras
---

Four IMX900 camera NXS Pods on two NXS Hubs, one NXS Hub on each camera connector, and an IMU on one NXS Pod. You end with four ROS 2 image topics at 30 fps and one IMU topic.

## You need

* A host set up with its deployment guide, [NVIDIA Jetson](../deploy-jetson/) or [SiMa.ai Modalix](../deploy-modalix/).
* ROS 2 on the host, which `nxs install` of the deployment guide installs.
* Two NXS Hubs with their power leads.
* Two flat cables between the NXS Hubs and your host, same-side ones (Type A). An opposite-side cable short-circuits your host.
* Four IMX900 camera NXS Pods with a coax each.
* One IAM20680 Click.
* A keyboard and display, or a serial console, for the reboot.

## 1. Connect the hardware

:::caution[Make every connection cold]
Take out every power supply, the NXS Hubs' first and then your host's, before you touch the flat cable, a coax or a camera head. A supply that is plugged in and switched off still counts as connected. It can destroy your host's camera inputs, as §5.1 of the [NXS Hub datasheet](https://aliensense.github.io/nxs-docs/hub/datasheet/) says. To change a Click later, pulling both NXS Hubs' power leads is enough, and your host may stay on.
:::

1. If the rig runs, park it with `nxs down`.
2. Pull the power lead of every NXS Hub on your host.
3. Shut your host down with `sudo poweroff`.
4. Take out your host's power supply.
5. Seat the Click on the first NXS Pod's socket.
6. Connect the Click's NXS Pod to link A of the first NXS Hub and another NXS Pod to link B.
7. Plug that NXS Hub into CAM0.
8. Connect the other two NXS Pods to the second NXS Hub.
9. Plug it into CAM1.
10. Connect your host's power supply.
11. Wait until your host has started.
12. Connect both NXS Hubs' power leads. The NXS Pods draw their power over the coax.

`nxs` calls a camera connector a port, `cam0` and `cam1`, and a link `<port>/<link>`, such as `cam0/A`.

## 2. Copy the rig profile

Copy this guide's rig profile to your declaration and print it. The copy replaces the declaration you have, so move one you want to keep aside first:

```sh
cp /opt/aliensense/profiles/two-hubs-four-cameras.yaml /etc/aliensense/suite.yaml
cat /etc/aliensense/suite.yaml
```

```yaml
# Two NXS Hubs, four cameras: an NXS Hub on CAM0 and one on CAM1, an IMX900 NXS Pod on each of the four
# links, free-running at 30 fps, an IAM20680 Click on the NXS Pod of CAM0's link A.
# Install: an NXS Hub on CAM0 and one on CAM1; an IMX900 NXS Pod on each link; the IAM20680 Click on the
# NXS Pod of CAM0's link A.
# Guide: Four cameras on two NXS Hubs.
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
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters:
      alias: 0x32
      door: 0x33
  camera-cam0-a:
    type: framos,imx900
    parameters:
      fps: 30
      mode: mode6_1920x1080_raw10
  click-nxs-pod-cam0-a:
    type: iam20680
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
  nxs-hub-cam1:
    type: maxim,max96792a
    parameters:
      csi_lanes: 2
  ser-cam1-a:
    type: maxim,max96793
  nxs-pod-cam1-a:
    type: nxs-pod
    parameters:
      alias: 0x32
      door: 0x33
  camera-cam1-a:
    type: framos,imx900
    parameters:
      fps: 30
      mode: mode6_1920x1080_raw10
  ser-cam1-b:
    type: maxim,max96793
  nxs-pod-cam1-b:
    type: nxs-pod
    parameters:
      alias: 0x34
      door: 0x35
  camera-cam1-b:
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
  enc-cam1-a:
    type: encoder
    parameters:
      codec: jpeg
  enc-cam1-b:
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
  click-nxs-pod-cam0-a.mikrobus:
  - nxs-pod-cam0-a.mikrobus
  ser-cam0-b.gmsl:
  - nxs-hub-cam0.gmsl.B
  nxs-pod-cam0-b.ser:
  - ser-cam0-b.csi
  camera-cam0-b.csi:
  - nxs-pod-cam0-b.head
  nxs-hub-cam1.csi:
  - host.cam1
  ser-cam1-a.gmsl:
  - nxs-hub-cam1.gmsl.A
  nxs-pod-cam1-a.ser:
  - ser-cam1-a.csi
  camera-cam1-a.csi:
  - nxs-pod-cam1-a.head
  ser-cam1-b.gmsl:
  - nxs-hub-cam1.gmsl.B
  nxs-pod-cam1-b.ser:
  - ser-cam1-b.csi
  camera-cam1-b.csi:
  - nxs-pod-cam1-b.head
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
  host.cam1.frames.A:
  - ros2.frames
  - enc-cam1-a.frames
  enc-cam1-a.encoded:
  - ros2.frames
  host.cam1.frames.B:
  - ros2.frames
  - enc-cam1-b.frames
  enc-cam1-b.encoded:
  - ros2.frames
  nxs-pod-cam0-a.samples:
  - ros2.records
```

The first key, `nxs`, names the release the file is written for. Each link's chain runs from its NXS Hub through the serializer and the NXS Pod to the camera. The last connections draw the topics. Each link's frames feed the `ros2` node and a JPEG encoder, whose output feeds the `ros2` node too. The IMU NXS Pod's samples feed the `ros2` node. The `host` node carries your host's type, `jetson` on a Jetson and `modalix` on a SiMa.ai Modalix.

Check the file against your hardware:

```sh
nxs describe
```

```
declaration: OUT OF TUNE (2 finding(s))
  ! nodes.host.parameters.cam0_lanes: /boot/extlinux/extlinux.conf holds another boot table than the generation's
  - nxs compose
  ! nodes.host.parameters.cam1_lanes: /boot/extlinux/extlinux.conf holds another boot table than the generation's
  - nxs compose
```

The two findings mean your host has not booted the two ports' boot table yet, and the next step clears both. On a Modalix they name `/boot/uboot.env`. A host that composed another declaration before may also read `declaration differs from generation N: nxs compose`, which the next step clears too. Any other finding names a place in your file to correct first.

## 3. Compose

```sh
nxs compose
```

```
…
cam0: <files> hold another boot table than the generation's
cam0: reboot needed
…
```

`nxs compose` asks for your password once, for the boot table it writes. The boot table line names each boot file the table changes, the overlays of both ports among them. On a Modalix it names each overlay in `/boot/boot-0` and `/boot/boot-1`, then `/boot/uboot.env`. On a Jetson it names each overlay in `/boot/camera-dtbos`, then `/boot/extlinux/extlinux.conf`. Each port prints such a line, then `<port>: reboot needed`. The NXS Pod whose Click waits for that reboot has a line after it, with `reboot, then nxs compose` under it.

After the reboot `nxsd` uploads the IMX900 personality to each NXS Pod that lacks it, and the NXS Pod keeps it across power cycles. Reboot now, before you start a port with another command:

```sh
sudo reboot
```

## 4. Check the ports

After the reboot `nxsd` brings both ports up on its own. The first time takes four minutes or more on a Jetson, later starts about two. `nxsd` first builds the tuning for your cameras and puts this release's firmware on each NXS Pod. Until a port is up, `nxs describe` reads `nxsd is bringing the port up` for it. If both stay down, run `nxs compose` and reboot once more.

```sh
nxs describe cam0
```

```
cam0/A: framos,imx900 1920x1080 RAW10, up
cam0/B: framos,imx900 1920x1080 RAW10, up
cam0: NXS Hub maxim,max96792a
  alive yes
  fsync off
  csi.overflow 0
cam0: link A
  locked yes
  video yes
cam0: link B
  locked yes
  video yes
cam0: link A camera door @0x33
  state READY
  mode mode6_1920x1080_raw10
cam0: link B camera door @0x35
  state READY
  mode mode6_1920x1080_raw10
cam0: nxs-hub-cam0 csi.csi 2 lanes at 2400 Mbps
cam0: nxs-hub-cam0 mezz.csi 2 lanes at 2400 Mbps
cam0 settled: 162 values of generation 1 (--json lists them)
```

Each link's line names its camera's mode and its state. The NXS Hub, each link and each camera door follow, one row per value the port read. `fsync off` is what you want here, since each camera runs at its own rate and no trigger paces it. `nxs describe cam1` prints the same for the second port. A camera runs when its line reads `up`. The command can exit 0 with a camera down.

Then run `nxs compose` again. It puts the IAM20680's personality on its NXS Pod, which the first run could not reach before the reboot:

```sh
nxs compose
```

```
generation 1 stands: the declaration did not change
✓ nxs-pod-cam0-a (i2c /dev/i2c-cam0@0x32)
…
    active: Iam20680
…
```

The `active` line names the personality that runs for the Click. The NXS Pod keeps it across power cycles, so later boots need no second run. Exchange an NXS Pod for another one with every power supply out, as step 1 says. It needs `nxs compose` again, and only `nxs describe` tells you so. If that compose prints a `retune` line, the values it names last until the next power cut. [§5.11 of the manual](../../reference/nxs-integration-manual/#511-camera-ports-declare-compose) shows how to store them.

Then bring `cam0` up once more. `nxsd` starts the IMU's topics with that bring-up, and both cameras of `cam0` stop until it ends:

```sh
nxs up cam0
```

It ends on `cam0: up, generation <N>`. Later boots start the topics by themselves.

## 5. Read what a camera offers on your host

```sh
nxs describe cam0/A
```

```
camera-cam0-a: framos,imx900
  connector csi
    port csi.csi: csi output (clock in csi_clock)
…
  parameter exposure: behind an NXS Hub the cameras run the NXS Hub's exposure (apply)
…
  parameter mode: mode7_1032x776_raw10, mode6_1920x1080_raw10, mode0_2064x1552_raw12, allpixel_2064x1552_raw10, default mode7_1032x776_raw10 (run)
…
  program check: prove a door against the description it serves
```

This output is a Modalix's. The first line names the camera node on link A and its type. Each `parameter` line states what the parameter admits at this place in your declaration, or why it takes no value there. The `mode` line lists the camera's modes, your declared `mode6_1920x1080_raw10` among them.

## 6. Watch the streams

On the host's desktop, logged in as the same user, run the four links into windows. `nxsd`'s camera node holds each link, and `nxssrc` attaches to it. `gst-launch-1.0` comes with `gstreamer1.0-tools`:

```sh
sudo apt install -y gstreamer1.0-tools
gst-launch-1.0 nxssrc port=cam0 link=A ! videoconvert ! autovideosink nxssrc port=cam0 link=B ! videoconvert ! autovideosink nxssrc port=cam1 link=A ! videoconvert ! autovideosink nxssrc port=cam1 link=B ! videoconvert ! autovideosink
```

Four windows open, one per link. Press Ctrl+C to end the pipeline.

## 7. Read the topics

On a Jetson, set up the new shell first. A Modalix's login shell has ROS 2 sourced.

```sh
source /opt/ros/jazzy/setup.bash
export FASTDDS_BUILTIN_TRANSPORTS=UDPv4
```

The second line lets a shell of another user than `nxsd`'s read the topics, because Fast DDS's shared memory does not cross users. Two hosts on one subnet read each other's `/nxs/cam0` topics, under the same names, unless each host has its own `ROS_DOMAIN_ID`. Export your host's in this shell too.

```sh
ros2 topic list | grep nxs
```

```
/nxs/cam0/A/camera_info
/nxs/cam0/A/image_raw
/nxs/cam0/A/image_raw/compressed
/nxs/cam0/A/imu
/nxs/cam0/A/temperature
/nxs/cam0/B/camera_info
/nxs/cam0/B/image_raw
/nxs/cam0/B/image_raw/compressed
/nxs/cam1/A/camera_info
/nxs/cam1/A/image_raw
/nxs/cam1/A/image_raw/compressed
/nxs/cam1/B/camera_info
/nxs/cam1/B/image_raw
/nxs/cam1/B/image_raw/compressed
```

The first call can show some of these topics or none, since ROS 2 is still finding them. If one is missing, run the command again. The list also holds a topic that a program only listens to, so the counts below show what arrives.

Each topic is one connection the profile draws. Each link's frames feed the `ros2` node and a JPEG encoder, and the IMU NXS Pod's samples feed the `ros2` node.

On a Jetson, the four cameras share one I²C controller with the IMU. While they adjust to the light, as after each start, the IMU topic can lose samples. This is calculated, not measured. The `nxsd` journal names each gap, and a fixed exposure avoids them, as §5.10 of the [Integration & Operation Manual](../../reference/nxs-integration-manual/) shows.

See that the IMU's samples arrive. Press Ctrl+C to end the count:

```sh
ros2 topic hz /nxs/cam0/A/imu
```

```
…
average rate: 100.934
	min: 0.000s max: 0.163s std dev: 0.01423s window: 1015
…
```

New lines come each second, with an average near 100 Hz, the rate your file's IAM20680 runs at. The warning `does not appear to be published yet` can stand before them. If no `average rate` line comes within 10 seconds, run `nxs up cam0` once more.

Count each camera's rate over 15 s on `camera_info`, which the node publishes with every frame:

```sh
for t in cam0/A cam0/B cam1/A cam1/B; do ros2 topic hz /nxs/$t/camera_info --window 300 & done; sleep 15; kill %1 %2 %3 %4
```

```
average rate: 30.020
average rate: 29.994
average rate: 30.051
average rate: 30.010
```

All four cameras publish at 30 Hz.

## 8. Park

```sh
nxs down
```

```
…
cam0: parked
cam1: parked
```

Every declared port parks: each NXS Hub's output gates off and each NXS Pod parks its camera. `nxs up`, or the next boot, brings them back.

## Next steps

* Lock two cameras to one frame trigger: [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/).
* Mix a monochrome camera with a colour one: [Monochrome and colour cameras on one NXS Hub](../mono-camera/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
