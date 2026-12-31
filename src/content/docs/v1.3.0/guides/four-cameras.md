---
title: Four cameras on two NXS Hubs
sidebar:
  order: 8
slug: v1.3.0/guides/four-cameras
---

Four IMX900 camera NXS Pods on two NXS Hubs, one NXS Hub on each camera connector, and an IMU on one NXS Pod. You end with four ROS 2 image topics at 30 fps and one IMU topic.

## You need

* A host set up with its deployment guide, [NVIDIA Jetson](../deploy-jetson/) or [SiMa.ai Modalix](../deploy-modalix/).
* ROS 2 on the host, which `nxs install` of the deployment guide installs. On JetPack 6.2.1, read `humble` for `jazzy` in every command.
* Two NXS Hubs with their power leads.
* Four IMX900 camera NXS Pods with a coax each.
* One IAM20680 Click.
* A keyboard and display, or a serial console, for the reboot.

## 1. Connect the hardware

:::caution[Make every connection cold]
Take out every power supply, the two NXS Hubs' first and then your host's, before you touch the flat cable or a coax. A supply that is plugged in but switched off still counts as connected, and it can destroy your host's camera inputs. Use a same-side flat cable (Type A) only, since an opposite-side one short-circuits your host. Power up the host first and the NXS Hub last, and power down the other way round ([NXS Hub datasheet, §5.1](../../hub/datasheet/#51-power-sequencing)).
:::

1. If the rig runs, park it with `nxs down`.
2. Pull the power lead of every NXS Hub on your host.
3. Shut your host down with `sudo poweroff`, then take out its power supply.
4. Seat the Click on the first NXS Pod's socket.
5. Connect the Click's NXS Pod to link A of the first NXS Hub and another NXS Pod to link B.
6. Plug that NXS Hub into CAM0.
7. Connect the other two NXS Pods to the second NXS Hub.
8. Plug it into CAM1.
9. Connect your host's power supply and wait until the host has started.
10. Connect both power leads. The NXS Pods draw their power over the coax.

`nxs` calls a camera connector a port, `cam0` and `cam1`, and a link `<port>/<link>`, such as `cam0/A`.

## 2. Copy the rig profile

Copy this guide's rig profile to your declaration and print it:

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
declaration: IN TUNE
…
```

`IN TUNE` means every value in the file is one your hardware offers. A host that composed another declaration before prints `declaration: OUT OF TUNE (1 finding(s))`. Its finding reads `declaration differs from generation N: nxs compose`, and the next step clears it.

## 3. Compose

```sh
nxs compose
```

```
…
cam0: /boot/uboot.env holds another boot table than the generation's
cam0: reboot needed
…
```

`nxs compose` asks for your password once, for the boot table it writes. The boot table line names your host's boot files, `/boot/uboot.env` on a Modalix. Each port that waits for the boot ends on `<port>: reboot needed`. After the reboot `nxsd` uploads the IMX900 personality to each NXS Pod that lacks it, and the NXS Pod keeps it across power cycles. Reboot:

```sh
sudo reboot
```

## 4. Check the ports

After the reboot `nxsd` brings both ports up on its own, in about two minutes on a Jetson.

```sh
nxs describe cam0
```

```
cam0/A: framos,imx900 1920x1080 RAW10, up
cam0/B: framos,imx900 1920x1080 RAW10, up
cam0: NXS Hub maxim,max96792a
  alive yes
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
cam0 settled: 162 values of generation 1 (--json lists them)
```

Each link's line names its camera's mode and its state. The NXS Hub, each link and each camera door follow, one row per value the port read. `nxs describe cam1` prints the same for the second port. A camera runs when its line reads `up`. The command can exit 0 with a camera down.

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

On a Jetson, source `/opt/ros/jazzy/setup.bash` in the new shell first. Export `FASTDDS_BUILTIN_TRANSPORTS=UDPv4` there too where the shell is another user's than `nxsd`'s, because Fast DDS's shared memory does not cross users. A Modalix's login shell has it sourced. Two hosts on one subnet read each other's `/nxs/cam0` topics, under the same names, unless each host has its own `ROS_DOMAIN_ID`. Export your host's in this shell too.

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

The first call can show some of these topics or none, since ROS 2 is still finding them. If one is missing, run the command again.

If `/nxs/cam0/A/imu` is missing or brings no data, the NXS Pod does not hold the Click's personality. Release 1.4.0 puts it there with `nxs compose`. [Update to that release](../../../v1.4.0/reference/nxs-integration-manual/#37-update-from-an-earlier-release) for the IMU's topics.

Each topic is one connection the profile draws. Each link's frames feed the `ros2` node and a JPEG encoder, and the IMU NXS Pod's samples feed the `ros2` node.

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
