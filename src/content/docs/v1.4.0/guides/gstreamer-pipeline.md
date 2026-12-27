---
title: A camera link in a GStreamer pipeline
sidebar:
  order: 11
slug: v1.4.0/guides/gstreamer-pipeline
---

Two IMX900 camera NXS Pods on the NXS Hub on CAM1, their frames in GStreamer pipelines of your own. You end with both links in one pipeline at 30 fps, each buffer stamped with its frame's hardware stamp. `nxsd` keeps publishing the same frames on ROS 2 beside your pipelines.

## You need

* A host set up with its deployment guide, [NVIDIA Jetson](../deploy-jetson/) or [SiMa.ai Modalix](../deploy-modalix/).
* The rig of [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/), composed and streaming. Its two camera NXS Pods sit on links A and B of the NXS Hub on CAM1, frame-synced.

An NXS Pod is the sensor computer at the far end of a coax link, here with a camera head on it. The NXS Hub is the GMSL deserializer board on a camera connector of your host, with two coax links, `A` and `B`. `nxs` calls that connector a port, `cam1`.

## 1. Install the gstreamer node

The `gstreamer` node is `nxssrc`, a GStreamer source element of one camera link. The deployment guide's `nxs install` builds it with every node. Install it alone:

```sh
nxs install gstreamer
```

```
building nxssrc
installed gstreamer X.Y.Z, nxssrc for GStreamer 1.24
```

The install builds the element against your host's GStreamer, after apt installs the build packages your host lacks. It puts `libgstnxs.so` in `~/.local/share/gstreamer-1.0/plugins`, which GStreamer reads for every pipeline you run. `building nxssrc` says the build has started, and the last line names the GStreamer release the element is built for. A second run with nothing changed builds nothing.

The build packages leave out GStreamer's own commands, `gst-inspect-1.0` and `gst-launch-1.0`. Install them:

```sh
sudo apt install -y gstreamer1.0-tools
```

A host that has them already prints `gstreamer1.0-tools is already the newest version`. Check the element. `| cat` prints its page at once, where the command alone opens a viewer that `q` closes:

```sh
gst-inspect-1.0 nxssrc | cat
```

```
Factory Details:
  Rank                     none (0)
  Long-name                NXS link source
  Klass                    Source/Video
  Description              A camera link's frames with their hardware stamps: the capture's own memory where downstream's caps name it, else one copy
  Author                   Aliensense
…
  capture             : A link's capture file, in place of port and link
…
  format              : The image the session hands out, mono8, rgb8 or nv12, in place of the capture file's; on a served link the owner's, which rgba8 names for a colour link's device buffers
…
  link                : The port's camera link, A
…
  port                : The port, cam0: with link, the capture file of the generation the host runs
…
```

GStreamer finds the element, and the four properties shown name the link and the image.

## 2. Attach a pipeline to a link

`nxsd` runs a camera node on each link the declaration draws into the `ros2` node, as the dashboard's profile draws both. That node is the link's owner, the one process that holds the link's capture session. `nxssrc` attaches to the owner and opens no session of its own, so your pipeline runs beside the ROS 2 topics. Keep `nxsd` running and run link A into a sink:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A num-buffers=300 ! fakesink
```

```
Setting pipeline to PAUSED ...
Pipeline is live and does not need PREROLL ...
Setting pipeline to PLAYING ...
…
nxssrc0: cam1/A framos,imx900 1920x1080 RGB 30 fps, stamps hardware
```

The element's line names the link, its camera, the frame's geometry and format, and the link's rate. The pipeline ends by itself after 300 frames, 10 s at the link's 30 fps.

The element asks the owner for each frame and gets the newest one it has not had. A pipeline that stalls loses its own frames, and the capture never waits for it. A link the declaration draws into no `ros2` node has no owner, so one program reads it. Use GStreamer's `tee` when your pipeline needs the picture twice. Draw the link into the `ros2` node to run several programs on one camera.

:::note[A gap in the frames' numbers]
The element warns once, at the first frame your pipeline lost, and the pipeline runs on:

```
WARNING: from element /GstPipeline:pipeline0/GstNxsSrc:nxssrc0: cam1/A: a gap of 2 in the frames' numbers: downstream is slower than the link, or the capture did not hand those frames out
```

Each buffer's offset is its frame's number, so a gap in the offsets is a lost frame. A sink slower than the link loses frames, and so does a capture that never hands a frame out. If your sink is slower than the link, use a faster sink or set a lower rate for the link.
:::

## 3. Run two pipelines on one link

Every consumer of a link attaches to the same owner. In a first terminal, run link A for 1800 frames, 60 s at the link's 30 fps:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A num-buffers=1800 ! fakesink
```

Leave it running. Within that minute, run a second pipeline on link A in a second terminal:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A num-buffers=300 ! fakesink
```

```
…
nxssrc0: cam1/A framos,imx900 1920x1080 RGB 30 fps, stamps hardware
```

Both pipelines run, and link A's ROS 2 topic keeps its rate. The second pipeline ends after 300 frames, and the first after its 1800. A link offers 8 seats to its consumers. A consumer past the last seat ends with `cam1/A: every seat of the link's frames is taken (8)`.

## 4. Pick the image

An attached element hands on the owner's image. The capture file, which each compose writes for a link, names `rgb8` for a colour camera and `mono8` for a monochrome one. The caps are `video/x-raw` at the link's geometry and rate, in `RGB` or `GRAY8`. The `format` property stays empty or names that image. Ask for NV12 to see the refusal:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A format=nv12 num-buffers=300 ! fakesink
```

```
…
ERROR: from element /GstPipeline:pipeline0/GstNxsSrc:nxssrc0: cam1/A: the link's frames are rgb8, not nv12: convert in the pipeline
```

The owner converts for no consumer. Leave `format` empty and convert in your pipeline with `videoconvert`:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A num-buffers=300 ! videoconvert ! video/x-raw,format=NV12 ! fakesink
```

```
…
nxssrc0: cam1/A framos,imx900 1920x1080 RGB 30 fps, stamps hardware
```

The element hands on RGB, and `videoconvert` turns each buffer into NV12 for the sink. The pipeline ends by itself after 300 frames.

## 5. Read the hardware stamp

Run both links of the NXS Hub in one pipeline:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A num-buffers=300 ! fakesink nxssrc port=cam1 link=B num-buffers=300 ! fakesink
```

```
…
nxssrc0: cam1/A framos,imx900 1920x1080 RGB 30 fps, stamps hardware
nxssrc1: cam1/B framos,imx900 1920x1080 RGB 30 fps, stamps hardware
```

Each element attaches to its link's owner. On a SiMa.ai Modalix too, both links stream under the port's owners, and a pipeline attaches to either link.

Each buffer's PTS is its frame's stamp on the pipeline's clock, under the same law as the ROS 2 camera node's `header.stamp`. Each buffer also carries a `GstReferenceTimestampMeta` with the caps `timestamp/x-nxs-frame`. It holds the frame's start of frame in nanoseconds on `CLOCK_MONOTONIC`, the capture hardware's own stamp. The buffer's offset is the frame's index in the link's sequence.

The NXS Hub triggers both cameras together, so a frame of A and the frame of B it pairs with carry stamps close together. Pair each frame of A with the frame of B whose stamp is nearest, within half a frame period. Read the stamp in an element of your own with `gst_buffer_get_reference_timestamp_meta()` and the caps `timestamp/x-nxs-frame`. The pipeline ends by itself after 300 frames, 10 s at the link's 30 fps.

## 6. Hand the frame on without a copy

The caps of the element after `nxssrc` pick each frame's memory. An element whose caps name a device memory gets a device seat, the capture's own buffer, and no process copies the frame. Any other element gets one copy. On a Jetson that buffer is `NVMM` memory in RGBA, which NVIDIA's `nvvidconv` names in its caps. So `nvvidconv` and `nvjpegenc` take the frame as it is. Encode link A to JPEG:

```sh
gst-launch-1.0 nxssrc port=cam1 link=A num-buffers=300 ! nvvidconv ! nvjpegenc ! fakesink
```

```
…
nxssrc0: cam1/A framos,imx900 1920x1080 RGBA 30 fps, stamps hardware
```

The caps carry `video/x-raw(memory:NVMM)` in `RGBA`, and no CPU copies the picture. A device seat holds two frames at a time, one in flight and one the sink keeps. The pipeline ends by itself after 300 frames, 10 s at the link's 30 fps.

A caps filter after `nxssrc` forces a memory. `video/x-raw ! videoconvert ! video/x-raw,format=RGBA` before `nvvidconv` forces a copy, since `nvvidconv` takes RGBA from system memory and no 3-byte RGB. `video/x-raw(memory:NVMM)` forces the device memory into an element that names none.

A link offers 2 device seats. A third pipeline into `nvvidconv` takes a copy seat and says `cam1/A: every device seat of the link's frames is taken: a copy seat instead`. A third that forces the device memory ends with `cam1/A: every device seat of the link's frames is taken (2): take a copy seat, or end a consumer`. A SiMa Modalix owner serves copies alone, so its pipelines take a copy seat.

## 7. Serve the port without nxsd

`nxs-camera` runs a port's owners on a host where `nxsd` does not run, and your pipelines attach to them as before. Stop `nxsd` and serve the port in a first terminal:

```sh
sudo systemctl stop nxsd
nxs-camera cam1
```

```
…
cam1/A: frames served at /home/<user>/.local/state/nxs/frames/cam1-A (rgb8 1920x1080, 8 seats; device buffers rgba8 NVMM, 2 seats of 2 frames)
…
cam1/B: frames served at /home/<user>/.local/state/nxs/frames/cam1-B (rgb8 1920x1080, 8 seats; device buffers rgba8 NVMM, 2 seats of 2 frames)
```

Each served line names a link's socket, its image and its seats. The socket lies in the tool's state store, `~/.local/state/nxs`, or `/var/lib/aliensense/cam` on a host with the shared store ([Integration Manual §3.2](../../reference/nxs-integration-manual/)). The owners' lines print in this terminal. Run step 2's pipeline in a second terminal, and it attaches as under `nxsd`.

Press Ctrl+C in the first terminal. `nxs-camera` ends its owners and exits 0, and each attached pipeline says `cam1/A: the link's owner ended` and stops.

:::note[A pipeline with nothing serving its link]
With neither `nxsd` nor `nxs-camera` running, `nxssrc` opens the link's session in its own process and holds it alone. A second consumer then ends with the holder's line and the step that serves every consumer:

```
cam1/A: a GStreamer pipeline (pid 4321) holds the link's capture session alone
  - end it: the link's owner, where the declaration draws one, then serves every consumer (nxs-camera cam1 A where nxsd is stopped)
```
:::

## 8. Start a consumer of your own on a Jetson

On a SiMa.ai Modalix, skip to step 9.

A consumer that is not `nxssrc`, such as NVIDIA's `nvarguscamerasrc`, opens a capture session of its own and attaches to no owner. A second session on a link's camera fails both. So run it with `nxsd` stopped and no `nxs-camera` running, as step 7 leaves your host. Bring the port up yourself:

```sh
nxs up cam1
```

```
…
cam1: up, generation 1
cam1: ros2-cam1-A, ros2-enc-cam1-a, ros2-cam1-B, ros2-enc-cam1-b, ros2-nxs-pod-cam1-a, ros2-nxs-pod-cam1-b, enc-cam1-a and enc-cam1-b need nxsd: sudo systemctl start nxsd
```

The port is up on the current generation. The last line names the consumers that start under `nxsd` alone, so none of them runs in this step. Without `nxsd`, nothing marks a lost link down. A restart of the capture service leaves the links unnumbered until your next `nxs up cam1`.

This consumer does not restart the port's output either, and a session opened on a running output takes no frame. So the NXS Hub's output gate has to be closed as the source starts, and open soon after. Read the link's camera number in the capture stack, from the state store step 7 names. With the shared store, read `/var/lib/aliensense/cam/capture/cam1-A`:

```sh
grep camera_id ~/.local/state/nxs/capture/cam1-A
```

```
camera_id=1
```

Close the gate. Then start the source on that number, 1 here in `sensor-id=1`, for 300 buffers, with `gate-on` right behind it. The source waits a few seconds for its first frame and then gives up, so the gate must not open later. The sink prints one `chain` line for each buffer, and bash's own `time` times the run:

```sh
nxs nxs-hub-cam1 run gate-off
(sleep 0.3; nxs nxs-hub-cam1 run gate-on) &
TIMEFORMAT='%R s'; time gst-launch-1.0 -v nvarguscamerasrc sensor-id=1 num-buffers=300 ! fakesink silent=false > /tmp/argus.log 2>&1
wait; grep -c chain /tmp/argus.log
```

```
…
… s
300
```

The gate opens under the waiting session, and the session takes its frames from that start. The pipeline ends by itself after its 300th frame. At the link's 30 fps the run takes a little over 10 s, and the count reads `300`.

Where it reads `0`, the gate opened too late, and `/tmp/argus.log` holds `NvBufSurfaceFromFd Failed`. Run the whole block again then. A shorter run or a lower count is a stream that ended early. `gst-launch-1.0` exits 0 for that stream too.

## 9. Give the port back to nxsd

`nxsd` starts no camera node on a link that a lone session holds, so end every pipeline first. Then start `nxsd`:

```sh
sudo systemctl start nxsd
nxs describe cam1
```

```
cam1/A: framos,imx900 1920x1080 RAW10, up
cam1/B: framos,imx900 1920x1080 RAW10, up
…
```

`nxsd` keeps the port up again and runs its camera nodes on both links, and your pipelines attach to them. While `nxs describe cam1` prints `cam1: nxsd is bringing the port up`, wait and run it again.

## Next steps

* Publish the same links on ROS 2: [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/).
* Read the rules of several programs on one link: [Integration & Operation Manual](../../reference/nxs-integration-manual/) §4.11.
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
