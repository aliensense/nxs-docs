---
title: Getting started with an AI agent
sidebar:
  order: 15
slug: v1.4.0/guides/unboxing-mcp
---

Your NXS Pod and its FXOS8700 Click, set up from a chat with an AI agent that runs `nxs` on your host. Each call the agent makes is a command you could run yourself, and you end with a saved setup that survives a reboot. The steps are for a Jetson and do not cover a SiMa.ai Modalix.

## You need

* The NXS Hub on your Jetson's CAM1, powered, with the NXS Pod on its link A, as [Getting started with the NXS Pod](../unboxing/) connects them.
* A terminal on your Jetson, to edit the declaration in steps 5 and 6.
* A Claude Code session on your workstation that lists the `nxs` tools, as [NVIDIA Jetson deployment with an AI agent](../deploy-jetson-mcp/) leaves it.

## 1. Ask what is connected

```
What is connected to this host?
```

```
On cam1 an NXS Hub answers, maxim,max96792a. Behind its link A are the serializer,
an NXS Pod, nxs-pod-cam1-a, and its Click, fxos8700. Nothing is declared yet: there
is no suite.yaml, and this dry run wrote none.
```

The agent calls `describe`, which reads the declaration and sweeps no bus. With no declaration its one finding is `no declaration at /etc/aliensense/suite.yaml`. The agent then calls `generate` with `dry_run`, its default, which reads the camera buses and writes nothing. If `generate` reports `no camera bus is booted`, run `nxs compose` at a terminal on your Jetson, where it asks for your password. Reboot when it ends `host: reboot needed`.

## 2. Identify the NXS Pod

```
Blink the NXS Pod so I can find it.
```

```
Its status LED is lit for ten seconds.
```

The agent calls `run` with the program `identify` and no node, which reaches the one NXS Pod on the camera buses.

## 3. Read the sensor

```
Show me five samples from the NXS Pod.
```

```
  n   accel_x   accel_y   accel_z   mag_x     mag_y      mag_z     temp
      m/s^2     m/s^2     m/s^2     tesla     tesla      tesla     K
  1   0.115     -0.048    9.807     1.23e-05  -3.10e-06  4.41e-05  298.15
…
```

The agent calls `run` with the program `view` and `--count 5`.

## 4. Declare the rig

```
Declare this rig so the setup survives a reboot.
```

```
generate  dry_run=false
compose
describe

Declared the NXS Hub on cam1 and nxs-pod-cam1-a on its link A, running fxos8700.
suite.yaml is written; the port is up and the declaration is in tune.
```

`generate` seeds `suite.yaml` from what answered, and `compose` applies it with no reboot, since no camera is declared. It names the Click whose personality the NXS Pod holds, and no camera on a new one. If your rig differs, correct the file before the agent calls `compose`, as step 4 of [Getting started with the NXS Pod](../unboxing/#4-declare-and-compose) shows. To name the NXS Pod after its role, such as `imu-front`, rename its node and each connection that names it in the file.

## 5. Set a parameter

Open `/etc/aliensense/suite.yaml` on your Jetson and give the node `click-nxs-pod-cam1-a` an accelerometer range of 6 g, which its personality does not offer: `parameters: {accel_fs: 6}`.

```
I set accel_fs to 6 in suite.yaml. Apply the declaration.
```

```
compose

compose refused the declaration: accel_fs 6 is not offered, fxos8700 takes 2, 4
or 8. Nothing reached the NXS Pod. Put one of them in the file.
```

## 6. Apply the declaration

Change the value in the file to `accel_fs: 8`, then ask the agent:

```
Apply the declaration and tell me whether everything is in tune.
```

```
compose
describe

compose brought cam1 up on a generation with accel_fs at 8 on nxs-pod-cam1-a.
describe finds the declaration in tune.
```

## Next steps

* Let an agent on the host set up a whole robot from your words: [Set up a robot with an AI agent](../robot-with-an-agent/).
* Bring up two cameras and two sensors on the NXS Hub from a chat: [Multi-sensor dashboard with an AI agent](../multi-sensor-dashboard-mcp/).
* Run the same steps by hand: [Getting started with the NXS Pod](../unboxing/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
