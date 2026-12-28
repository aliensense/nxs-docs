---
title: Guides
sidebar:
  order: 0
slug: v1.4.0/guides
---

Read [WireSolver](wiresolver/) for the model every guide runs. Then start with [Choosing a host and a rig](getting-started/). Set up your host with the [NVIDIA Jetson deployment guide](deploy-jetson/) or the [SiMa.ai Modalix deployment guide](deploy-modalix/).

To hand the rig to an AI agent, give it [Set up a robot with an AI agent](robot-with-an-agent/): one page, and your robot in your own words.

To build it yourself, take a guide. The commands are the same on both hosts, and a step that is one host's says so:

* [Getting started with the NXS Pod](unboxing/): connect the NXS Hub and your first NXS Pod, read its sensor, and declare the rig.
* [Multi-sensor dashboard on ROS 2](multi-sensor-dashboard/): two cameras and two sensors on one NXS Hub, frame-synced, on one Foxglove time axis.
* [Four cameras on two NXS Hubs](four-cameras/): two ports, four cameras and an IMU, published on ROS 2.
* [Monochrome and colour cameras on one NXS Hub](mono-camera/): a monochrome head beside a colour one, `mono8` and `rgb8`.
* [Camera head without an NXS Pod](bare-camera/): a head behind its serializer, run by the host through the NXS Hub.
* [A camera link in a GStreamer pipeline](gstreamer-pipeline/): both links of an NXS Hub in a pipeline of your own, each buffer with its frame's hardware stamp.

Add a sensor or a camera that `nxs` does not ship:

* [Custom click personality](custom-sensor/): write a click personality for a sensor from its datasheet, run it, declare it and calibrate it.
* [Custom cam personality](custom-camera/): write a cam personality of your own for a head, here the IMX335, and bring the camera up.

Five of the guides, driven from Claude Code through the `nxs mcp` server:

* [NVIDIA Jetson deployment with an AI agent](deploy-jetson-mcp/)
* [Getting started with an AI agent](unboxing-mcp/)
* [Multi-sensor dashboard with an AI agent](multi-sensor-dashboard-mcp/)
* [Custom click personality with an AI agent](custom-sensor-mcp/)
* [Custom cam personality with an AI agent](custom-camera-mcp/)
