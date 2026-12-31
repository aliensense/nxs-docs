---
title: Multi-sensor dashboard on ROS 2
sidebar:
  order: 7
slug: v1.3.0/guides/multi-sensor-dashboard
---

Two IMX900 cameras, an IMU and a barometer on one NXS Hub, both cameras locked to one frame trigger. You watch all four live on one Foxglove dashboard on your laptop.

## You need

* A host set up with its deployment guide, [NVIDIA Jetson](../deploy-jetson/) on JetPack 7.2.1 or [SiMa.ai Modalix](../deploy-modalix/).
* ROS 2 Jazzy on the host, which `nxs install` of the deployment guide installs. On JetPack 6.2.1, read `humble` for `jazzy` in every command.
* One NXS Hub with its power lead.
* Two IMX900 camera NXS Pods with a coax each.
* An IAM20680 Click for NXS Pod A and an MS5611 Click for NXS Pod B.
* A laptop on the same network as the host, for Foxglove.
* A keyboard and display, or a serial console, for the reboot.

## 1. Connect the hardware

:::caution[Make every connection cold]
Take out both power supplies, the NXS Hub's first and then your host's, before you touch the flat cable or a coax. A supply that is plugged in but switched off still counts as connected, and it can destroy your host's camera inputs. Use a same-side flat cable (Type A) only, since an opposite-side one short-circuits your host. Power up the host first and the NXS Hub last, and power down the other way round ([NXS Hub datasheet, §5.1](../../hub/datasheet/#51-power-sequencing)).
:::

1. If the rig runs, park it with `nxs down`.
2. Pull the power lead of every NXS Hub on your host.
3. Shut your host down with `sudo poweroff`, then take out its power supply.
4. Seat the IAM20680 Click on link A's NXS Pod and the MS5611 Click on link B's.
5. Run a coax from each NXS Pod to its link of the NXS Hub, A and B.
6. Plug the NXS Hub into CAM1.
7. Connect your host's power supply and wait until the host has started.
8. Connect the NXS Hub's power lead. The NXS Pods draw their power over the coax.

`nxs` calls a camera connector a port, so the NXS Hub sits on `cam1`. With the NXS Hub on CAM0, write `cam0` for `cam1` everywhere in the declaration and in every command.

## 2. Declare and compose

Copy this guide's rig profile to your declaration and print it:

```sh
cp /opt/aliensense/profiles/one-hub-two-pods.yaml /etc/aliensense/suite.yaml
cat /etc/aliensense/suite.yaml
```

```yaml
# One NXS Hub, two NXS Pods: two IMX900 NXS Pods on links A and B of the NXS Hub on CAM1, frame-synced,
# an IAM20680 Click on NXS Pod A and an MS5611 Click on NXS Pod B, one gain for the pair.
# Install: the NXS Hub on CAM1; an IMX900 NXS Pod on each link, the IAM20680 Click on link A's NXS Pod and
# the MS5611 Click on link B's.
# Guide: Multi-sensor dashboard on ROS 2.
nxs: "1.3"
nodes:
  host:
    type: jetson
  nxs-hub-cam1:
    type: maxim,max96792a
    parameters:
      csi_lanes: 2
      sync_source: fsync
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
      mode: mode6_1920x1080_raw10
  click-nxs-pod-cam1-a:
    type: iam20680
    parameters:
      sample_rate: 250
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
      mode: mode6_1920x1080_raw10
  click-nxs-pod-cam1-b:
    type: ms5611
  ros2:
    type: ros2
  enc-cam1-a:
    type: encoder
    parameters:
      codec: jpeg
  enc-cam1-b:
    type: encoder
    parameters:
      codec: jpeg
connections:
  nxs-hub-cam1.csi:
  - host.cam1
  ser-cam1-a.gmsl:
  - nxs-hub-cam1.gmsl.A
  nxs-pod-cam1-a.ser:
  - ser-cam1-a.csi
  camera-cam1-a.csi:
  - nxs-pod-cam1-a.head
  click-nxs-pod-cam1-a.mikrobus:
  - nxs-pod-cam1-a.mikrobus
  ser-cam1-b.gmsl:
  - nxs-hub-cam1.gmsl.B
  nxs-pod-cam1-b.ser:
  - ser-cam1-b.csi
  camera-cam1-b.csi:
  - nxs-pod-cam1-b.head
  click-nxs-pod-cam1-b.mikrobus:
  - nxs-pod-cam1-b.mikrobus
  camera-cam1-a.gain:
  - camera-cam1-b.gain_in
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
  nxs-pod-cam1-a.samples:
  - ros2.records
  nxs-pod-cam1-b.samples:
  - ros2.records
```

On a SiMa.ai Modalix the host's line reads `type: modalix`, since `nxs install` types each profile for its host.

The first key, `nxs`, names the release the file is written for. Each link's chain runs from the NXS Hub through the serializer and the NXS Pod to the camera. The `gain` connection gives the pair one gain. The last connections draw the topics. Each link's frames feed the `ros2` node and a JPEG encoder, whose output feeds the `ros2` node too. Each NXS Pod's samples feed the `ros2` node, and a connection you leave out gives no topic.

:::note[Another rig on a SiMa.ai Modalix]
On a Modalix `nxs generate` ends with `nxs host: no capture modes for cam0` and writes no declaration. Keep the copied profile there and edit it to your rig. If the NXS Pod on link A carries no Click, delete these three entries from `/etc/aliensense/suite.yaml`, each with the lines under it:

* The node `click-nxs-pod-cam1-a`.
* The connection `click-nxs-pod-cam1-a.mikrobus`.
* The connection `nxs-pod-cam1-a.samples`.

The entries of link B read `cam1-b` in place of `cam1-a`.
:::

If your NXS Pods carry no Clicks, or your rig changed since you declared it, declare what answers in place of the profile. `nxs generate` keeps a declaration it finds, so move yours aside first:

```sh
mv /etc/aliensense/suite.yaml /etc/aliensense/suite.yaml.before
nxs generate
```

```
…
wrote /etc/aliensense/suite.yaml (8 node(s)); next: nxs compose
```

The last line names the declaration it wrote and counts its nodes. `hardware.yaml` beside it holds what answered. Your file then declares those two NXS Pods and no Click. It draws each link's topics as the profile draws them.

If you swapped a camera head, `nxs generate` does not name the new one, and the camera's type stays yours to declare. It names no camera of a new NXS Pod either, and it names the Click that NXS Pod left the factory with. Correct the file as step 4 of [Getting started with the NXS Pod](../unboxing/#4-declare-and-compose) shows.

Check the file against your hardware:

```sh
nxs describe
```

The first line reads `declaration: IN TUNE`, which means the declaration holds on this hardware.

Compose. `nxsd` runs each camera node in the ROS 2 environment `nxs install` recorded:

```sh
nxs compose
```

```
…
cam1: reboot needed
```

The port's boot table takes effect at the next boot, so the command ends with `cam1: reboot needed` and exits 3. After the reboot `nxsd` uploads the IMX900 personality to each NXS Pod once, and the NXS Pod keeps it across power cycles.

:::caution[The boot table changes what your host boots]
On a Jetson the entry it boots today stays untouched, and the original file is copied to `extlinux.conf.bak-nxs`. If a boot goes wrong, the entry that worked is one menu selection away.
:::

Reboot your host:

```sh
sudo reboot
```

After the reboot `nxsd` brings the port up on its own, in about two minutes on a Jetson. Check the port:

```sh
nxs describe cam1
```

```
cam1/A: framos,imx900 1920x1080 RAW10, up
cam1/B: framos,imx900 1920x1080 RAW10, up
cam1: NXS Hub maxim,max96792a
  alive yes
  csi.overflow 0
cam1: link A
  locked yes
  video yes
cam1: link B
  locked yes
  video yes
cam1: link A camera door @0x33
  state READY
  mode mode6_1920x1080_raw10
cam1: link B camera door @0x35
  state READY
  mode mode6_1920x1080_raw10
cam1 settled: 157 values of generation 1 (--json lists them)
```

Each link's line names its camera and its mode, and reads `up`. The NXS Hub's rows follow, then each link's and each camera door's. The last line counts the values the compose settled for the port. Both links run frame-synced at 30 fps, since your declaration names frame sync and no rate. While it prints `cam1: nxsd is bringing the port up`, wait and run it again.

Check the whole declaration:

```sh
nxs describe
```

```
declaration: IN TUNE
cam1/A: framos,imx900 1920x1080 RAW10, up
cam1/B: framos,imx900 1920x1080 RAW10, up
…
cam1 settled: 157 values of generation 1 (--json lists them)
```

`declaration: IN TUNE` means the declaration holds on this hardware, and the port's lines of `nxs describe cam1` follow it. Both NXS Pods ride the port's links, so they and their Clicks print no line of their own. Step 3 streams the Clicks' samples.

## 3. Watch the streams

With a display on your host, run both links into one GStreamer pipeline. `gst-launch-1.0` comes with `gstreamer1.0-tools`, which step 1 of [A camera link in a GStreamer pipeline](../gstreamer-pipeline/) installs. Each `nxssrc` attaches to the camera node `nxsd` runs on its link, so the ROS 2 topics keep running:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A ! videoconvert ! autovideosink nxssrc port=cam1 link=B ! videoconvert ! autovideosink
```

```
…
nxssrc0: cam1/A framos,imx900 1920x1080 RGB 30 fps, stamps hardware
nxssrc1: cam1/B framos,imx900 1920x1080 RGB 30 fps, stamps hardware
```

One window opens per link. Each element's line names its link, its camera, the frame's size and format, and the link's rate. Press Ctrl+C to end the pipeline. `nxsd` copies A's gain to B every half second.

To hold both cameras at one fixed gain, add `gain: 20` to the NXS Hub's `parameters` and run `nxs compose`.

To stream the Clicks' samples, name the NXS Pod. An NXS Pod's sample queue has one consumer, and `nxsd` runs each NXS Pod's sample bridge on it. So end the pipeline and stop `nxsd` first:

```sh
sudo systemctl stop nxsd
nxs nxs-pod-cam1-a run view --count 3
nxs nxs-pod-cam1-b run view --count 3
```

```
Streaming Iam20680 — 7 fields, 14B/sample, every_nth=1 (ctrl-C to stop)
…
Streaming Ms5611 — 2 fields, 8B/sample, every_nth=1 (ctrl-C to stop)
…
```

If a view prints `No personality loaded.`, the NXS Pod does not hold the Click's personality. Release 1.4.0 puts it there with `nxs compose`. [Update to that release](../../../v1.4.0/reference/nxs-integration-manual/#37-update-from-an-earlier-release) for the Clicks' samples and topics.

The IAM20680 streams seven fields and the MS5611 two. Each view prints its three samples and ends. Start `nxsd` again, and it runs the camera nodes and the sample bridges:

```sh
sudo systemctl start nxsd
```

While `nxs describe cam1` prints `cam1: nxsd is bringing the port up`, wait and run it again.

## 4. Sync the cameras

Run the pair at 25 fps:

```sh
nxs nxs-hub-cam1 set sync_source=fsync sync_fps=25
```

```
…
link A: trigger 1 on its camera door at 0x33
link B: trigger 1 on its camera door at 0x35
…
cam1: verified 25.0 fps (A 25.0, B 25.0)
```

The `set` counted two seconds of frames on both links and verified 25.0 fps on each. Under frame sync the exposure is the trigger pulse's low time, so a lower rate is a longer exposure. Run step 3's pipeline again to watch the pair at 25 fps:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A ! videoconvert ! autovideosink nxssrc port=cam1 link=B ! videoconvert ! autovideosink
```

```
…
nxssrc0: cam1/A framos,imx900 1920x1080 RGB 25 fps, stamps hardware
nxssrc1: cam1/B framos,imx900 1920x1080 RGB 25 fps, stamps hardware
```

The next boot brings the pair back at 30 fps. To keep 25 fps, add `sync_fps: 25` to the NXS Hub's `parameters` and run `nxs compose`. `nxs generate --freeze` writes the running rate into the file the same way.

A rate the pair does not deliver is refused with the rate each camera delivered, and the previous sync stays. On a Jetson's two lanes 60 fps is refused, and four lanes, which its `cam1` carries, run the pair at 60 fps. `nxs describe nxs-hub-cam1` lists the rates your port takes on its `parameter sync_fps` line. `nxs nxs-hub-cam1 set sync_source=free` returns the port to free running.

## 5. Check the delivered rate

Each camera node of `nxsd` writes a `stamp lag` line to `nxsd`'s journal once a minute. Two minutes after the `set`, read the last line of each link's node:

```sh
journalctl -u nxsd -b | grep 'stamp lag' | tail -2
```

```
<date> <host> nxsd[<pid>]: stamp lag <ms> ms, 25.0 fps
<date> <host> nxsd[<pid>]: stamp lag <ms> ms, 25.0 fps
```

Each line gives one camera node's mean stamp lag and the rate its link delivered over that minute. Both links deliver 25.0 fps, the rate the `set` verified. The lines name no link, and the process ID tells the two nodes apart.

## 6. Publish the ROS 2 topics

`nxs install` built `nxs_ros2`, the package that serves your cameras to Foxglove, and installed the Foxglove bridge beside it.

:::note[This step is a Jetson's]
A Modalix's ROS 2 under `/usr/local/ros2` takes no `ros-jazzy-*` packages from apt, the Foxglove bridge among them. Its `nxsd` publishes the topics the profile draws from boot, and this guide does not cover its dashboard.
:::

Your shell exports `FASTDDS_BUILTIN_TRANSPORTS=UDPv4`, so a shell of another user than `nxsd`'s reads the topics too. Fast DDS's shared memory does not cross users. Two hosts on one subnet read each other's `/nxs/cam1` topics, under the same names, unless each host has its own `ROS_DOMAIN_ID`. Export your host's in each shell of this step too. List the topics:

```sh
source /opt/ros/jazzy/setup.bash
export FASTDDS_BUILTIN_TRANSPORTS=UDPv4
ros2 topic list | grep nxs
```

```
/nxs/cam1/A/camera_info
/nxs/cam1/A/image_raw
/nxs/cam1/A/image_raw/compressed
/nxs/cam1/A/imu
/nxs/cam1/A/temperature
/nxs/cam1/B/camera_info
/nxs/cam1/B/image_raw
/nxs/cam1/B/image_raw/compressed
/nxs/cam1/B/pressure
/nxs/cam1/B/temperature
```

The first call can show some of these topics or none, since ROS 2 is still finding them. If one is missing, run the command again.

Each topic is one connection the profile draws. Each link's frames feed the `ros2` node and a JPEG encoder, and each NXS Pod's samples feed the `ros2` node. Each camera's `image_raw` carries full-rate `rgb8` frames, stamped at the exposure. The daemon's journal line `no calibration at /etc/aliensense/camera_info/cam1_A.yaml: camera_info carries zeros` is harmless, since your cameras have no calibration file there yet.

Start the Foxglove launch, which runs the bridge on TCP port 8765:

```sh title="Terminal 1"
source /opt/ros/jazzy/setup.bash
export FASTDDS_BUILTIN_TRANSPORTS=UDPv4
source "$(nxs ros2 --package)"
ros2 launch nxs_ros2 foxglove.launch.py
```

```
[foxglove_bridge-1] [INFO] [1793356430.907909448] [foxglove_bridge]: Server listening on port 8765
```

Foxglove shows each link's `image_raw/compressed`, which the link's JPEG encoder fills. Two full-rate raw streams are more than a websocket carries.

:::note[H.264 in place of JPEG]
Set `codec: h264` on the link's encoder node in `/etc/aliensense/suite.yaml`, such as `enc-cam1-a`, and run `nxs compose`. Then point the Image panel at `/nxs/cam1/<link>/image_raw/h264`, which Foxglove plays in the same panel. An Orin Nano has no hardware video encoder, so its H.264 encodes on the CPU.
:::

## 7. Build the dashboard

On your laptop, install Foxglove from [its download page](https://foxglove.dev/download). Choose **Open connection**, then **Foxglove WebSocket**, and enter `ws://<the host's address>:8765`. Add five panels:

* An **Image** panel on `/nxs/cam1/A/image_raw/compressed`.
* An **Image** panel on `/nxs/cam1/B/image_raw/compressed`.
* A **Plot** panel on `/nxs/cam1/A/imu`, with the three `linear_acceleration` fields.
* A **Plot** panel on `/nxs/cam1/B/pressure`, with its `fluid_pressure` field.
* A **Parameters** panel, which shows each camera node's ROS 2 parameters.

Tilt the rig. The acceleration traces swing with the pictures on one time axis, and the pressure holds. Save the layout in Foxglove.

Each camera node carries its camera's rows as ROS 2 parameters, the rows the Parameters panel shows. List link A's on the host:

```sh
ros2 param list /cam1_A
```

```
```

A row's value in the panel follows the camera. A set in the panel runs `nxs cam1/A set`, and it lasts until the next `nxs compose`.

:::note[The plots stay empty]
A host clock seconds off your laptop's puts every sample outside the plot. Where `timedatectl show --property=NTPSynchronized --value` prints `no`, give your host a time source as its deployment guide shows.
:::

## 8. Park the port

```sh
nxs down cam1
```

```
…
NXS Pod A: park (imx900)
NXS Pod B: park (imx900)
cam1: parked
```

The port's consumers end, the capture output gates off and each NXS Pod parks its camera, its LED back to two flashes. `nxs up cam1`, or the next boot, brings the port back.

## Next steps

* Write a click personality for a Click that `nxs` does not know yet: [Custom click personality](../custom-sensor/).
* Run the same steps from a chat: [Multi-sensor dashboard with an AI agent](../multi-sensor-dashboard-mcp/).
* Read a link's frames in Python without ROS, with `nxs.camera.frames("cam1", "A")`: [Integration & Operation Manual](../../reference/nxs-integration-manual/).
