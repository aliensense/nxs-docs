---
title: Multi-sensor dashboard with an AI agent
sidebar:
  order: 16
slug: v1.3.0/guides/multi-sensor-dashboard-mcp
---

Two frame-synced IMX900 camera NXS Pods, an IMU and a barometer on one NXS Hub, set up from a chat with an AI agent. You compose and reboot at a terminal on your Jetson, and open Foxglove yourself.

## You need

* Two IMX900 camera NXS Pods, A with the IAM20680 Click and B with the MS5611, as [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/) connects them.
* A Claude Code session connected to your Jetson as in [NVIDIA Jetson deployment with an AI agent](../deploy-jetson-mcp/).
* ROS 2 Jazzy and the camera node, which `nxs install` of the [NVIDIA Jetson deployment guide](../deploy-jetson/) installs.
* A keyboard and display, or a serial console, on your Jetson for the reboot.

## 1. Realize the declaration

```sh
cp /opt/aliensense/profiles/one-hub-two-pods.yaml /etc/aliensense/suite.yaml
nxs compose
```

`nxs compose` asks for your password for the boot table it writes under `/boot`, a prompt the agent's `compose` cannot answer. Reboot with `sudo reboot`. `nxsd` then brings the port up on its own in about two minutes. Ask the agent what changed:

```
I composed the declaration and rebooted. Tell me what changed.
```

```
…
with both links up.
```

## 2. Check the port

```
Is the camera port up as declared?
```

```
…
cam1: the NXS Hub answers, and both links are up. Link A runs framos,imx900 at
…
```

Both cameras are up, frame-synced at 30 fps with one gain, since the declaration names no rate. If the agent reports that `nxsd` is bringing the port up, wait as it asks and ask again.

## 3. Sync the cameras and count the frames

```
Run both cameras on their shared frame trigger at 25 fps, then tell me what
arrived on each link.
```

```
set       node=nxs-hub-cam1  values={sync_source: fsync, sync_fps: 25}
…
it: verified 25.0 fps (A 25.0, B 25.0).
```

Under frame sync the trigger pulse's low time is the exposure, so you ask for a rate and no exposure. A shorter exposure needs a higher rate or less light. Two CSI lanes carry the pair up to 50 fps on a Jetson and 30 fps on a Modalix, and four lanes carry 60 fps. A rate the pair does not deliver is refused with the rate each camera delivered, and the previous sync stays.

The next boot brings the pair back at 30 fps. To keep 25 fps, add `sync_fps: 25` to the NXS Hub's `parameters` and ask the agent to apply it. `nxs generate --freeze` on your Jetson writes the running rate into your declaration the same way.

## 4. Read the Clicks

An NXS Pod's sample queue has one consumer, and `nxsd` runs each NXS Pod's sample bridge on it. The agent's view drains the queue, so stop `nxsd` at a terminal on your Jetson first:

```sh
sudo systemctl stop nxsd
```

Then ask the agent:

```
Show me three samples from each NXS Pod.
```

```
run  node=nxs-pod-cam1-a  program=view  args=[--count, 3]
…
nxs-pod-cam1-a (Iam20680, 250 Hz): accel_z reads gravity, the gyro is still.
nxs-pod-cam1-b (Ms5611): 101325 Pa, 297.4 K.
```

The IMU runs at 250 Hz, the `sample_rate` your declaration sets for it. Start `nxsd` again at the terminal, and it runs the camera nodes and the sample bridges:

```sh
sudo systemctl start nxsd
```

If the agent then reports that `nxsd` is bringing the port up, wait and ask again.

## 5. Build the dashboard

`nxsd` publishes the ROS 2 topics the profile draws from boot, in the ROS 2 environment `nxs install` recorded. Start the Foxglove launch at a terminal, the way step 6 of [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/) does. The agent has no tool for `ros2` or for a window on your laptop.

## 6. Park the port

```
Park the port.
```

```
down  target=cam1

cam1 is parked: the sensors are in standby and the capture output is gated off.
```

The next boot brings the port back, and so does the `up` tool.

## Next steps

* Write a click personality for a Click that `nxs` does not know yet, with the agent's help: [Custom click personality with an AI agent](../custom-sensor-mcp/).
* Run the same steps by hand in a terminal: [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/).
