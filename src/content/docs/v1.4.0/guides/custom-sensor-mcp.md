---
title: Custom click personality with an AI agent
sidebar:
  order: 17
slug: v1.4.0/guides/custom-sensor-mcp
---

From a chat, an AI agent writes a click personality for an IAM-20680 Click, uploads it to your NXS Pod and applies its declaration. You install it at the terminal, since the personality store is root-owned, and calibrate the NXS Pod there. The steps are for a Jetson and do not cover a SiMa.ai Modalix.

## You need

* Your Jetson and NXS Pod with the IAM-20680 Click swapped in, as [Custom click personality](../custom-sensor/) swaps it. Your declaration draws no samples of the NXS Pod, so no sample bridge takes the queue that `view` reads. If you calibrated the NXS Pod before under `my_imu` or `iam20680`, run `nxs run calibrate reset` on your Jetson first.
* Claude Code on your workstation with the `nxs-generate-personality` skill and nxs, installed as [Custom click personality](../custom-sensor/) installs them. The session reaches the nxs tools on your Jetson as in [NVIDIA Jetson deployment with an AI agent](../deploy-jetson-mcp/).

## 1. Write the personality

```
/nxs-generate-personality https://www.mikroe.com/6dof-imu-9-click — name it my_imu, do not copy the existing personality
```

The skill writes `my_imu.py` and `my_imu.yaml` from the datasheet, compiles them and prints its report. Copy the directory to your Jetson:

```sh title="On your workstation"
scp -r my_imu <user>@<jetson>:
```

## 2. Run it

```
Upload my_imu/my_imu.py to the NXS Pod at 200 Hz and 8 g, then show me five samples.
```

```
…
Five samples at 200 Hz: accel_z reads gravity, the gyro is still.
```

Then, without moving the NXS Pod, ask for the shipped personality at the same parameters and compare the two answers column by column:

```
Upload iam20680 to the NXS Pod at 200 Hz and 8 g, then show me five samples.
```

They agree within noise.

## 3. Declare it

```sh title="On your Jetson"
nxs install ./my_imu
```

In `/etc/aliensense/suite.yaml`, name the NXS Pod `imu-a` and declare `my_imu` at 200 Hz and 8 g, as [Custom click personality](../custom-sensor/) does. Then ask the agent:

```
Apply the declaration and report the suite's state.
```

```
…
compose brought cam1 up with my_imu declared on imu-a. The declaration is in tune,
so the NXS Pod runs my_imu.
```

## 4. Set a parameter

Open `/etc/aliensense/suite.yaml` on your Jetson and set `sample_rate: 100` in the `parameters` of the Click node, `click-imu-a`. Then ask the agent:

```
I set imu-a's sample_rate to 100 in suite.yaml. Apply it and report the suite's state.
```

```
…
compose brought cam1 up with sample_rate 100 declared on imu-a.
The declaration is in tune.
```

The NXS Pod then boots at 100 Hz on its own. `compose` refuses a value the personality does not offer, and `describe` lists the offered ones, as in [Getting started with an AI agent](../unboxing-mcp/). To experiment, ask the agent to set a value on the hardware instead:

```
Set the NXS Pod's sample_rate to 250 on the hardware.
```

```
…
imu-a runs at 250 Hz. The declaration still says 100, so a compose puts 100 back.
```

```sh title="On your Jetson"
nxs generate --freeze
```

```
…
froze the camera ports into /etc/aliensense/suite.yaml
✓ imu-a: froze
    sample_rate: 100→250
```

The device wins: the Click's node in the file takes the value the NXS Pod runs, as the last line says. Then ask the agent to `Apply the declaration.` Its `compose` makes the NXS Pod boot at 250 Hz.

## 5. Calibrate at the terminal

Calibrate the NXS Pod with the still measurement and the eight poses, as [Custom click personality](../custom-sensor/) calibrates it.

## Next steps

* Write a cam personality from a chat: [Custom cam personality with an AI agent](../custom-camera-mcp/).
* Run the same steps by hand: [Custom click personality](../custom-sensor/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
