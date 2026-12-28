---
title: Overview
sidebar:
  order: 1
slug: v1.4.0/getting-started/overview
---

An NXS Pod is a sensor co-processor. It runs a sensor's personality as sandboxed bytecode on its own virtual machine. It serves samples in SI units to a host over I2C, Cyphal/serial or Cyphal/CAN.

A personality is uploaded at run time, so a new sensor needs no firmware rebuild. The pod describes every output field it serves, so a host decodes any sensor with no code written for that sensor. A sensor on a mikroBUS Click board with a datasheet can get a personality: the SDK's generation skill reads the datasheet and writes one.

An NXS Hub brings two GMSL camera links into a host over MIPI CSI-2. A camera rig is declared in one `suite.yaml`, and `nxs compose` brings it up on a Jetson or on a Modalix.

Working with NXS takes three pieces:

1. An NXS Pod, with a sensor on its mikroBUS socket or a camera on its MIPI connector. The hardware section covers connectors, power and ratings.
2. A host that reaches the pod. A Jetson, a Modalix, an embedded Linux board or a Linux development machine with a serial or CAN adapter serves.
3. The `nxs` host tool. It composes a declared rig, describes a node, runs a node's programs and sets its parameters.

## Typical workflow

1. Install the host tool: the package `aliensense-nxs`, then `nxs install`.
2. Connect the pod to the host, with every power supply out while you handle a cable ([NXS Hub datasheet, §5.1](../../hub/datasheet/#51-power-sequencing)).
3. Read what the pod serves: `nxs describe`.
4. Upload a personality for the sensor: `nxs run upload iam20680 --param sample_rate=250`.
5. View decoded samples with `nxs run view`, or take them over Cyphal or as ROS 2 topics.
6. Declare the rig in `suite.yaml`.
7. Run `nxs compose`, which saves each declared personality in its pod's store.

## The documentation set

* [Install](../install/) puts the host tool on the host and makes first contact with a pod.
* The [Hardware](../../hardware/product-description/) section is the physical reference: boards, connectors, electrical characteristics and mechanical drawings.
* The [Guides](../../guides/) start with WireSolver, the model every rig runs on.
* The [Reference](../../reference/) is the released document set: the host interface, the integration and operation manual, and the personality references. It is mirrored from each release, so it matches the firmware that release ships.
