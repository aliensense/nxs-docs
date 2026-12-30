---
title: Getting started with the NXS Pod
sidebar:
  order: 6
slug: v1.3.0/guides/unboxing
---

One NXS Pod with an FXOS8700 Click, on an NXS Hub on your host's CAM1, the port `nxs` calls `cam1`. You end with the first samples in SI units, a declaration your host restores at every boot and the NXS Pod reachable by name. If your NXS Hub is on CAM0, read `cam0` wherever you see `cam1`.

## You need

* A host set up with its deployment guide, [NVIDIA Jetson](../deploy-jetson/) or [SiMa.ai Modalix](../deploy-modalix/).
* The NXS box: the NXS Pod, a mikroBUS Shuttle with an FXOS8700 Click and a coax cable.
* An NXS Hub, in its own box, with its power lead.

## 1. Connect the hardware

:::caution[Make every connection cold]
Take out both power supplies, the NXS Hub's first and then your host's, before you touch the flat cable or a coax. A supply that is plugged in but switched off still counts as connected, and it can destroy your host's camera inputs. Use a same-side flat cable (Type A) only, since an opposite-side one short-circuits your host. Power up the host first and the NXS Hub last, and power down the other way round ([NXS Hub datasheet, §5.1](../../hub/datasheet/#51-power-sequencing)).
:::

1. If the rig runs, park it with `nxs down`.
2. Pull the power lead of every NXS Hub on your host.
3. Shut your host down with `sudo poweroff`, then take out its power supply.
4. Push the Click onto the Shuttle until it sits flat.
5. Push the Shuttle onto the NXS Pod's mikroBUS socket until it sits flat.
6. Run the coax from the NXS Pod to link A of the NXS Hub.
7. Plug the NXS Hub into CAM1.
8. Connect your host's power supply and wait until the host has started.
9. Connect the NXS Hub's power lead. The NXS Pod draws its power over the coax.

The NXS Pod's green LED flashes once a second while the NXS Pod boots. Within a few seconds a second flash joins it, which means the personality in the NXS Pod's `CLICK` socket found the Click and is measuring. A fast blink, four times a second, means the sensor did not answer, almost always because the Click is not fully seated. Push it down, and the NXS Pod recovers by itself.

A single flash that never turns into two means no personality runs. Upload the shipped one with `nxs run upload fxos8700`. It runs until the NXS Pod loses its power, and release 1.4.0 stores it with step 4's `nxs compose`.

## 2. Find the NXS Pod

```sh
nxs describe
```

```
declaration: OUT OF TUNE (1 finding(s))
  ! no declaration at /etc/aliensense/suite.yaml
```

No declaration stands yet, so `nxs describe` names that one finding and exits nonzero. It reads the declaration and sweeps no bus. Step 4's `nxs generate` reads what answers on the camera buses and writes the declaration. Make sure that you and `nxs` are looking at the same box:

```sh
nxs run identify
```

```
Identify: status LED lit on i2c /dev/i2c-cam1@0x30 (10 s)
```

## 3. Read the sensor

```sh
nxs run view --count 5
```

```
Streaming Fxos8700 — 7 fields, 13B/sample, every_nth=1 (ctrl-C to stop)

                                         accel_x     accel_y     accel_z       mag_x       mag_y       mag_z        temp
                                         (m/s^2)     (m/s^2)     (m/s^2)     (tesla)     (tesla)     (tesla)        (°C)
[     - Hz] n= 6126 ts=...                0.1963    -0.03352       9.855    3.39e-05    -1.7e-05   -7.34e-05       21.12
[ 200.0 Hz] n= 6127 ts=...                0.1915    -0.02394       9.864    3.32e-05   -1.74e-05   -7.44e-05       21.12
…
Stopped after 5 samples in 25ms (200.0 Hz avg)
```

These are your first samples, in metres per second squared, tesla and degrees Celsius. An NXS Pod from the box streams at the default 100 Hz, and this capture ran at 200 Hz.

## 4. Declare and compose

:::note[On a SiMa.ai Modalix, copy the rig profile]
On a Modalix `nxs generate` ends with `nxs host: no capture modes for cam0` and writes no declaration. Copy this guide's rig profile in its place:

```sh
cp /opt/aliensense/profiles/pod-with-click.yaml /etc/aliensense/suite.yaml
```

With the NXS Hub on CAM0, run `sed -i 's/cam1/cam0/g' /etc/aliensense/suite.yaml` after the copy. Go on where this step prints the declaration. Your file differs from the printed one, and both are right. It begins with three comment lines and sets the NXS Hub's `csi_lanes` to 2. Where `nxs compose` then prints `reboot needed`, reboot and run it again.
:::

```sh
nxs generate
```

```
…
B: link not locked, nothing behind it
…
wrote /etc/aliensense/suite.yaml (5 node(s)); next: nxs compose
```

Link B of your NXS Hub has nothing behind it. The last line names the declaration `nxs generate` wrote and counts the nodes it found. They are the host, the NXS Hub on `cam1`, the serializer of link A, your NXS Pod and its Click. The run then adds a sixth node, `ros2`, with the connection that feeds it your NXS Pod's samples. The run also writes what answered to `/etc/aliensense/hardware.yaml`, with no line of its own.

If the run ends `nothing found; nothing written`, check the NXS Hub's power lead and the NXS Pod's LED. To reseat the coax, take out both power supplies first, as step 1 says. If it prints `no camera bus is booted`, your host has not rebooted since its deployment guide's `nxs compose`. Run `nxs compose`, and reboot when it prints `host: reboot needed`. The deployment guide gave `/etc/aliensense` to the `i2c` group, so you edit its files without `sudo`. Print the declaration:

```sh
cat /etc/aliensense/suite.yaml
```

```
nxs: '1.3'
nodes:
  host:
    type: jetson
  nxs-hub-cam1:
    type: maxim,max96792a
  ser-cam1-a:
    type: maxim,max96793
  nxs-pod-cam1-a:
    type: nxs-pod
    parameters:
      alias: 0x32
      door: 0x33
  click-nxs-pod-cam1-a:
    type: fxos8700
  ros2:
    type: ros2
connections:
  nxs-hub-cam1.csi:
  - host.cam1
  ser-cam1-a.gmsl:
  - nxs-hub-cam1.gmsl.A
  nxs-pod-cam1-a.ser:
  - ser-cam1-a.csi
  click-nxs-pod-cam1-a.mikrobus:
  - nxs-pod-cam1-a.mikrobus
  nxs-pod-cam1-a.samples:
  - ros2.records
```

On a Modalix the host node's `type` reads `modalix`. The first key, `nxs`, names the release the file is written for. The `ros2` node publishes what the file draws into it. The last connection feeds your NXS Pod's samples into it, so `nxsd` publishes them on ROS 2 topics. A topic the file does not draw is not published.

On a Jetson, the rig profile `/opt/aliensense/profiles/pod-with-click.yaml` declares this rig with the NXS Hub's `csi_lanes` at 2. A second Jetson can copy that profile in place of `nxs generate`.

:::note[Another Click, no Click, or a camera]
The rig profile names the FXOS8700. `nxs generate` names the Click whose personality your NXS Pod holds, and a new NXS Pod holds the one it left the factory with. Neither knows what you plugged in. So compare the file with your hardware, and correct it in an editor before you apply it.

After your NXS Hub's power came up, the file may name no NXS Pod. Then copy this guide's rig profile over it and correct that one:

```sh
cp /opt/aliensense/profiles/pod-with-click.yaml /etc/aliensense/suite.yaml
```

- **Another Click.** Set the `type` of `click-nxs-pod-cam1-a` to its personality, such as `iam20680`. The [Device Reference](../../reference/nxs-device-reference/#4-shipped-personalities) lists them in §4.
- **No Click.** Delete the node `click-nxs-pod-cam1-a` and the connections `click-nxs-pod-cam1-a.mikrobus` and `nxs-pod-cam1-a.samples`, each with the lines under it. With no camera either, delete the node `ros2` too.
- **A camera on the NXS Pod.** A new NXS Pod holds no camera's personality, so the file names no camera. Add its node under `nodes` and its connection under `connections`, here for an IMX900. An IMX335 is `framos,imx335`.

```yaml
nodes:
  camera-cam1-a:
    type: framos,imx900
connections:
  camera-cam1-a.csi:
  - nxs-pod-cam1-a.head
```

Then draw the camera's topics into the file with `nxs generate --draw`. With a camera declared, `nxs compose` may print `reboot needed`: reboot, and run it again.

`nxs compose --dry-run` reads your file and changes nothing.
:::

Apply the file. `nxs compose` records it as a generation and hands that to `nxsd`. It asks for your password once per root step:

```sh
nxs compose
```

```
…
cam1: up, generation 1
```

The last line means the port `cam1` runs the generation `nxs compose` recorded from your file, your NXS Pod with it. No camera is declared, so you do not need to reboot. Check the file against the hardware:

```sh
nxs describe
```

```
declaration: IN TUNE
…
```

`IN TUNE` means every value in the file is one your hardware offers. Your NXS Pod answers by name too, `nxs-pod-cam1-a`, as the next step shows. Its sample queue has one consumer, and `nxsd`'s sample bridge reads it for the ROS 2 topics. Run `nxs run view` only where no sample bridge of that NXS Pod runs.

## 5. Set a parameter

```sh
nxs describe nxs-pod-cam1-a
```

```
nxs-pod-cam1-a: aliensense,nxs: NXS Pod
…
  parameters: the NXS Pod's own, read from a live NXS Pod
…
```

While `nxsd` runs, the NXS Pod's node lists its ports, pins and programs. Its `parameters` line says the NXS Pod serves its own values live. The Click's node lists the values its personality offers. `nxs describe click-nxs-pod-cam1-a` prints `parameter accel_fs: 2, 4, 8 g, default 4 (run)` among its lines. The accelerometer range, `accel_fs`, accepts 2, 4 or 8 g. Set it to 8 g:

```sh
nxs nxs-pod-cam1-a set accel_fs=8
```

```
accel_fs: 4 → 8
note: NXS Pod 'nxs-pod-cam1-a' is suite-managed — this change reverts on `nxs compose`; keep it with `nxs generate --freeze`
```

The note means the next `nxs compose` puts the declared value back. `set` and `compose` both refuse a value outside the list and print the list. A `set` lasts until the NXS Pod reboots. To keep it, give the Click's node in `/etc/aliensense/suite.yaml` a `parameters` entry:

```yaml
  click-nxs-pod-cam1-a:
    type: fxos8700
    parameters:
      accel_fs: 8
```

`nxs generate --freeze` writes the NXS Pod's running values into the file without an editor. Apply the file, then check it against your hardware:

```sh
nxs compose
nxs describe
```

`describe` reads `declaration: IN TUNE`. Release 1.4.0 saves the personality with 8 g in the NXS Pod's store with that `compose`, so the NXS Pod boots with it. [Update to that release](../../../v1.4.0/reference/nxs-integration-manual/#37-update-from-an-earlier-release) to keep the value. On release 1.3.0 a `set` value lasts until the NXS Pod reboots.

## Next steps

* Bring up two cameras and two sensors on one NXS Hub in one dashboard: [Multi-sensor dashboard on ROS 2](../multi-sensor-dashboard/).
* Write a click personality from a datasheet: [Custom click personality](../custom-sensor/).
* Run the same steps from a chat with an AI agent: [Getting started with an AI agent](../unboxing-mcp/).
