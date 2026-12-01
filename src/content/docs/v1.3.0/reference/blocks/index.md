---
title: Blocks
sidebar:
  order: 0
slug: v1.3.0/reference/blocks
---

Each page describes one block type the release ships, from its own description. `nxs describe <type>` prints the same facts on any host.

## Hosts

* [Jetson host (jetson)](../hosts/jetson/): `jetson` is the host package of the Jetson host.
* [Generic Linux host (linux)](../hosts/linux/): `linux` is the host package of the generic Linux host.
* [SiMa host (modalix)](../hosts/modalix/): `modalix` is the host package of the SiMa host.

## NXS Hub

* [NXS Hub (maxim,max96792a)](max96792a/): The NXS Hub is the GMSL deserializer board on a host's camera connector, the MAX96792A deserializer.

## Serializers

* [MAX96793 serializer (maxim,max96793)](max96793/): The MAX96793 is the serializer at the far end of a link.

## NXS Pods and NXS Modules

* [NXS Pod (nxs-pod)](nxs-pod/): The NXS Pod is a sensor computer with a mikroBUS socket and a camera head or none.
* [NXS Module (nxs-module)](nxs-module/): An NXS Module is a compute module that serves the NXS map at its NXS Pod door.

## Cameras

* [Sony IMX335 cam personality (framos,imx335)](imx335/): `framos,imx335` is the Sony IMX335 cam personality for its head.
* [Sony IMX900 cam personality (framos,imx900)](imx900/): `framos,imx900` is the Sony IMX900 cam personality for its head.

## Click personalities

* [AS5047D click personality (as5047d)](as5047d/): `as5047d` is the click personality of the ams AS5047D 14-bit magnetic rotary encoder.
* [FXOS8700 click personality (fxos8700)](fxos8700/): `fxos8700` is the click personality of the NXP FXOS8700CQ 6-axis accelerometer and magnetometer.
* [IAM-20680 click personality (iam20680)](iam20680/): `iam20680` is the click personality of the TDK InvenSense IAM-20680 3-axis gyroscope, 3-axis accelerometer.
* [IIM-20670 click personality (iim20670)](iim20670/): `iim20670` is the click personality of the TDK InvenSense IIM-20670 6-axis IMU.
* [MC6470 click personality (mc6470)](mc6470/): `mc6470` is the click personality of the mCube MC6470 6-axis eCompass.
* [MS5611 click personality (ms5611)](ms5611/): `ms5611` is the click personality of the TE Connectivity MS5611-01BA03 barometer.
* [NEO-M9N click personality (neo\_m9n)](neo-m9n/): `neo_m9n` is the click personality of the u-blox NEO-M9N GNSS receiver.
* [ZED-F9P click personality (zed\_f9p)](zed-f9p/): `zed_f9p` is the click personality of the u-blox ZED-F9P multi-band RTK GNSS receiver.

## ROS 2 and GStreamer nodes

* [ROS 2 node (ros2)](ros2/): `ros2` publishes on ROS 2 what a declaration draws into it.
* [Encoder (encoder)](encoder/): `encoder` encodes a camera link's frames.

## Examples

* [The example gallery](../gallery/): the shipped rig profiles, drawn.
